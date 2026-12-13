import { describe, expect, it } from "vitest";
import type { Correction } from "@/site-content/site-content-types";
import { fingerprintRows } from "./sync-corrections-to-site";

const row = (id: string, status = "Verified") => ({ id, publication: "Pub 4012", page: "C-3", status }) as unknown as Correction;

describe("noticing whether the corrections changed", () => {
  it("gives the same fingerprint for the same rows in any order", () => {
    expect(fingerprintRows([row("a"), row("b")])).toBe(fingerprintRows([row("b"), row("a")]));
  });

  it("changes when a row changes", () => {
    expect(fingerprintRows([row("a")])).not.toBe(fingerprintRows([row("a", "Source checked")]));
  });
});
