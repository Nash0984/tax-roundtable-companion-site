import { describe, expect, it } from "vitest";
import { correctionToRow, parsePrimarySources, readCorrectionRow, belongsOnPublicSite } from "./corrections-sheet-layout";
import { checkCorrectionReport } from "./report-correction";

describe("member correction reports", () => {
  const report = { publication: "Pub 4012", page: "C-3", whatIsWrong: "Shows $5,200 instead of $5,300.", sourceLink: "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf" };

  it("becomes a hidden Reported row with no name", () => {
    const check = checkCorrectionReport(report, "2026-12-12", "abc");
    expect(check.kind).toBe("ready");
    if (check.kind !== "ready") return;
    expect(check.correction).toMatchObject({ status: "Reported", showOnSite: false, reportedBy: "Member form", id: "correction-pub-4012-c-3-abc" });
    expect(belongsOnPublicSite(check.correction)).toBe(false);
  });

  it("refuses personal details and missing fields", () => {
    expect(checkCorrectionReport({ ...report, whatIsWrong: "Client 123-45-6789 got a reject" }, "2026-12-12", "a").kind).toBe("refused");
    expect(checkCorrectionReport({ ...report, whatIsWrong: "Email me at jo@example.org" }, "2026-12-12", "a")).toEqual({ kind: "refused", reason: "personal-details" });
    expect(checkCorrectionReport({ ...report, publication: " " }, "2026-12-12", "a")).toEqual({ kind: "refused", reason: "missing-details" });
  });

  it("drops a source link that is not a secure web link", () => {
    const check = checkCorrectionReport({ ...report, sourceLink: "javascript:alert(1)" }, "2026-12-12", "a");
    expect(check.kind === "ready" && check.correction.primarySources).toEqual([]);
  });
});

describe("the Errata_Master sheet", () => {
  it("reads a row a moderator typed by hand", () => {
    const row = ["", "Pub 4012", "p. C-3", "", "Old limit.", "Use $5,300.", "", "verified", "no", "2026-12-12", "Rev. Proc. 2025-32 | https://www.irs.gov/pub/irs-drop/rp-25-32.pdf\nnot a link", "", ""];
    const correction = readCorrectionRow(row);
    expect(correction).toMatchObject({ id: "correction-pub-4012-p-c-3", status: "Verified", showOnSite: false, verifiedOn: "2026-12-12" });
    expect(correction?.primarySources).toEqual([{ label: "Rev. Proc. 2025-32", url: "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf" }]);
    expect(correction && belongsOnPublicSite(correction)).toBe(true);
  });

  it("writes and reads back the same row", () => {
    const check = checkCorrectionReport({ publication: "Pub 4491", page: "ix", whatIsWrong: "Missing update.", sourceLink: "" }, "2026-12-12", "z");
    if (check.kind !== "ready") throw new Error("expected a ready report");
    expect(readCorrectionRow(correctionToRow(check.correction))).toEqual(check.correction);
  });

  it("skips empty rows and uses a bare link as its own label", () => {
    expect(readCorrectionRow(["", "", "", "", ""])).toBeNull();
    expect(parsePrimarySources("https://www.irs.gov/x")).toEqual([{ label: "https://www.irs.gov/x", url: "https://www.irs.gov/x" }]);
  });
});
