import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  absentNumbers,
  dataService,
  figureNumbers,
  isAllowedSourceUrl,
  nextState,
  normalizeSourceText,
} from "./source-check-rules";

const t0 = new Date("2026-01-01T00:00:00Z");
const t1 = new Date("2026-01-02T00:00:00Z");
const t2 = new Date("2026-01-03T00:00:00Z");

describe("source check rules", () => {
  it("fetches only https pages on the listed hosts", () => {
    assert.equal(isAllowedSourceUrl("https://www.irs.gov/a.pdf"), true);
    assert.equal(isAllowedSourceUrl("http://www.irs.gov/a.pdf"), false);
    assert.equal(isAllowedSourceUrl("https://169.254.169.254/"), false);
    assert.equal(isAllowedSourceUrl("https://www.irs.gov.evil.example/"), false);
    assert.equal(isAllowedSourceUrl("https://unblock.federalregister.gov/"), false);
    assert.equal(isAllowedSourceUrl("https://www.irs.gov:8443/a"), false);
    assert.equal(isAllowedSourceUrl("not a url"), false);
  });

  it("finds whole numbers in the text of a source", () => {
    assert.deepEqual(figureNumbers("$80,000 to $90,000"), ["80,000", "90,000"]);
    assert.deepEqual(figureNumbers("No cap"), []);
    assert.deepEqual(figureNumbers("7.5% of income."), ["7.5"]);
    assert.deepEqual(absentNumbers("limit is $15,300.", ["5,300"]), ["5,300"]);
    assert.deepEqual(absentNumbers("limit is $5,300.", ["5,300"]), []);
    assert.deepEqual(absentNumbers("limit is $5,300,000", ["5,300"]), ["5,300"]);
    assert.deepEqual(absentNumbers("limit is 5", ["\\d"]), ["\\d"]);
  });

  it("keeps the page's own words", () => {
    assert.equal(
      normalizeSourceText("<nav>x</nav><main> A  <script>1</script>B </main>", "html"),
      "A B",
    );
    assert.equal(normalizeSourceText("<DIV8><P>A&#160;B</P></DIV8>", "html"), "A B");
    assert.equal(normalizeSourceText(" a \n b ", "text"), "a b");
  });

  it("uses the official data services for eCFR and the Federal Register", () => {
    assert.deepEqual(dataService("https://www.ecfr.gov/current/title-26/section-301.7216-2"), {
      kind: "ecfr",
      title: 26,
      part: "301",
      section: "301.7216-2",
    });
    const document = dataService(
      "https://www.federalregister.gov/documents/2026/12/23/2026-26208/application-of",
    );
    assert.equal(document?.kind, "document");
    assert.ok(document?.kind === "document" && document.url.startsWith(
      "https://www.federalregister.gov/api/v1/documents/2026-26208.json?fields[]=document_number",
    ));
    assert.equal(dataService("https://www.irs.gov/a.pdf"), null);
  });

  it("raises only what changed after the first sight", () => {
    const first = nextState(null, { sha256: "a", present: ["k:2"], absent: ["k:1"] }, t0);
    assert.equal(first.changed_at, null);
    assert.deepEqual(first.baseline_absent, ["k:1"]);
    assert.deepEqual(first.newly_absent, []);

    const second = nextState(first, { sha256: "b", present: [], absent: ["k:1", "k:2"] }, t1);
    assert.deepEqual(second.newly_absent, ["k:2"]);
    assert.equal(second.changed_at, t1);

    const third = nextState(second, { sha256: "c", present: ["k:2"], absent: ["k:1"] }, t2);
    assert.deepEqual(third.newly_absent, []);
    assert.equal(third.changed_at, t2);

    const fourth = nextState(third, { sha256: "d", present: ["k:2"], absent: ["k:1", "n:9"] }, t2);
    assert.deepEqual(fourth.newly_absent, []);
    assert.ok(fourth.baseline_absent.includes("n:9"));
  });

  it("keeps the fingerprint through failures and lists the third one", () => {
    const first = nextState(null, { sha256: "a", present: [], absent: [] }, t0);
    const once = nextState(first, { failure: "unreachable" }, t1);
    assert.equal(once.content_sha256, "a");
    assert.equal(once.last_status, "ok");
    const thrice = nextState(nextState(once, { failure: "unreachable" }, t1), { failure: "unreachable" }, t2);
    assert.equal(thrice.last_status, "unreachable");
    assert.equal(thrice.changed_at, null);
    const back = nextState(thrice, { sha256: "a", present: [], absent: [] }, t2);
    assert.equal(back.last_status, "ok");
    assert.equal(back.failures_in_a_row, 0);
    assert.equal(back.changed_at, null);
  });

  it("watches a number again once it has been found", () => {
    const errorPage = nextState(null, { sha256: "a", present: [], absent: ["k:1"] }, t0);
    const real = nextState(errorPage, { sha256: "b", present: ["k:1"], absent: [] }, t1);
    const gone = nextState(real, { sha256: "c", present: [], absent: ["k:1"] }, t2);
    assert.deepEqual(gone.newly_absent, ["k:1"]);
  });

  it("takes the baseline at the first successful download", () => {
    const failed = nextState(null, { failure: "unreachable" }, t0);
    const first = nextState(failed, { sha256: "a", present: [], absent: ["k:1"] }, t1);
    assert.equal(first.changed_at, null);
    assert.deepEqual(first.newly_absent, []);
  });
});
