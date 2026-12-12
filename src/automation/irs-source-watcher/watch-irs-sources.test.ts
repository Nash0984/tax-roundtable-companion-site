import { describe, expect, it } from "vitest";
import { fingerprintContent, sourceCheckId } from "./watch-irs-sources";

const html = (body: string) => new TextEncoder().encode(body);

describe("source fingerprints", () => {
  it("ignores scripts and spacing on web pages", () => {
    const first = fingerprintContent(html("<p>Volunteer   alert</p><script>track(1)</script>"), "text/html");
    const second = fingerprintContent(html("<p>Volunteer alert</p>\n<script>track(2)</script>"), "text/html; charset=utf-8");
    expect(first).toBe(second);
  });

  it("notices a changed figure", () => {
    expect(fingerprintContent(html("<p>$5,200</p>"), "text/html")).not.toBe(fingerprintContent(html("<p>$5,300</p>"), "text/html"));
  });

  it("uses a safe, stable record id for each address", () => {
    expect(sourceCheckId("https://www.irs.gov/pub/irs-pdf/p4012.pdf")).toMatch(/^[a-f0-9]{32}$/);
    expect(sourceCheckId("https://www.irs.gov/pub/irs-pdf/p4012.pdf")).toBe(sourceCheckId("https://www.irs.gov/pub/irs-pdf/p4012.pdf"));
  });
});
