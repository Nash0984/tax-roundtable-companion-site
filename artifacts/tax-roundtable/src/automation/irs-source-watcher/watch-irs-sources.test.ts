import { describe, expect, it } from "vitest";
import { fetchGovernmentPage, fingerprintContent, isWatchableSource, sourceCheckId } from "./watch-irs-sources";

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

describe("which source addresses the watcher opens", () => {
  it.each(["https://www.irs.gov/pub/irs-pdf/p4012.pdf", "https://www.govinfo.gov/app/details/USCODE", "https://revenue.pa.gov/", "https://www.revenue.state.mn.us/individual-income-tax"])("opens %s", (address) => {
    expect(isWatchableSource(address)).toBe(true);
  });

  it.each(["http://www.irs.gov/", "https://169.254.169.254/latest", "https://irs.gov.example.com/", "https://www.irs.gov:8443/", "https://user@www.irs.gov/", "https://state.mn.us.example.com/", "https://www.example.us/", "not a link"])("refuses %s", (address) => {
    expect(isWatchableSource(address)).toBe(false);
  });

  it("follows a redirect to another government page and refuses one that leaves", async () => {
    const pages: Record<string, Response> = {
      "https://www.irs.gov/old": new Response(null, { status: 301, headers: { location: "/new" } }),
      "https://www.irs.gov/new": new Response("ok", { status: 200 }),
      "https://www.irs.gov/away": new Response(null, { status: 302, headers: { location: "http://localhost:8080/" } }),
    };
    const fakeFetch = (async (input: string | URL | Request) => pages[String(input)] ?? new Response(null, { status: 404 })) as typeof fetch;
    expect(await (await fetchGovernmentPage("https://www.irs.gov/old", fakeFetch)).text()).toBe("ok");
    await expect(fetchGovernmentPage("https://www.irs.gov/away", fakeFetch)).rejects.toThrow("not a watched government page");
  });
});

describe("checking pages that are slow or failing", () => {
  it("gives up on a page that redirects in a loop", async () => {
    const loop = (async () => new Response(null, { status: 302, headers: { location: "https://www.irs.gov/loop" } })) as typeof fetch;
    await expect(fetchGovernmentPage("https://www.irs.gov/loop", loop)).rejects.toThrow("Too many redirects");
  });

  it("passes a failed page back as it is, for the job to record", async () => {
    const down = (async () => new Response("down", { status: 503 })) as typeof fetch;
    expect((await fetchGovernmentPage("https://www.irs.gov/", down)).status).toBe(503);
  });
});

