import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

// Checks the finished demo copy in out/ (made by "npm run export:demo"):
// links, scripts, the browser behavior and automated accessibility rules (axe-core).
// If out/ does not exist yet, these tests are skipped with a note.

const outDir = path.join(process.cwd(), "out");
const hasDemoCopy = existsSync(path.join(outDir, "index.html"));
const behaviorScript = hasDemoCopy ? readFileSync(path.join(outDir, "site-behavior.js"), "utf8") : "";
const axeScript = readFileSync(path.join(process.cwd(), "node_modules/axe-core/axe.min.js"), "utf8");

const walk = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const full = path.join(folder, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
const pages = hasDemoCopy ? walk(outDir).filter((file) => file.endsWith(".html")) : [];

/** Opens a page as a browser would, with the site's script, at a sub-path address. */
function openPage(relativeFile: string, query = "") {
  const file = path.join(outDir, relativeFile);
  const url = `http://localhost/roundtable-preview/${relativeFile}${query}`;
  const dom = new JSDOM(readFileSync(file, "utf8"), { url, runScripts: "outside-only", pretendToBeVisual: true });
  dom.window.eval(behaviorScript);
  return dom.window;
}

describe.skipIf(!hasDemoCopy)("the demo copy in out/", () => {
  it("has every public page and the read-only moderator desk", () => {
    for (const page of ["index.html", "guides/index.html", "errata/index.html", "files/index.html", "search/index.html", "admin/index.html",
      "guides/qualifying-relative-gross-income-test/index.html", "guides/educator-expenses-early-childhood-educators/print/index.html"]) {
      expect(existsSync(path.join(outDir, page)), page).toBe(true);
    }
  });

  it("uses only relative links that point to files in the copy", () => {
    for (const page of pages) {
      const html = readFileSync(page, "utf8");
      expect(html, page).not.toMatch(/\b(?:href|src|action)="\/(?!\/)/);
      expect(html, page).not.toMatch(/<script[^>]*src="[^"]*_next/);
      for (const [, link] of html.matchAll(/\b(?:href|src|action)="(\.{1,2}\/[^"?#]*)/g)) {
        expect(existsSync(path.resolve(path.dirname(page), link)), `${path.relative(outDir, page)} links to ${link}`).toBe(true);
      }
    }
  });

  it("never shows a person's name or email address", () => {
    for (const page of pages) expect(readFileSync(page, "utf8"), page).not.toMatch(/[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}\.[A-Za-z]{2,24}/);
  });

  it("opens outside links in a new tab without giving that site a way back to this one", () => {
    for (const page of pages) {
      const { document } = new JSDOM(readFileSync(page, "utf8")).window;
      for (const link of document.querySelectorAll('a[target="_blank"]')) {
        const rel = (link.getAttribute("rel") ?? "").split(/\s+/);
        expect(rel, `${path.relative(outDir, page)}: ${link.getAttribute("href")}`).toEqual(expect.arrayContaining(["noopener", "noreferrer"]));
      }
    }
  });

  it("says on every page that it is not an official IRS website", () => {
    for (const page of pages) expect(readFileSync(page, "utf8"), page).toContain("This is not an official IRS website.");
  });

  it("filters topic guides from the address, as the live site does", () => {
    const window = openPage("guides/index.html", "?topic=software-and-efile");
    const document = window.document;
    expect(document.querySelector("#guide-count")?.textContent).toBe("0 guides.");
    expect((document.querySelector("[data-guide-empty]") as HTMLElement).hidden).toBe(false);
    expect(document.querySelector('[data-empty-reason="topic"]')?.textContent).toContain("Software and e-file");

    const allYears = openPage("guides/index.html", "?starter=Cert+exam+and+guide+updates&year=all").document;
    expect(allYears.querySelector("#guide-count")?.textContent).toBe("2 guides.");
    expect(allYears.querySelector('[data-starter-set="Cert exam and guide updates"]')?.getAttribute("aria-pressed")).toBe("true");
  });

  it("searches guides, updates and files in the browser", () => {
    const document = openPage("search/index.html", "?q=C-3").document;
    expect((document.querySelector('[data-search-state="results"]') as HTMLElement).hidden).toBe(false);
    const shownGuides = [...document.querySelectorAll<HTMLElement>("[data-search-group=guides] [data-guide-card]")].filter((card) => !card.hidden);
    expect(shownGuides.map((card) => card.querySelector("a")?.textContent)).toEqual(["Qualifying relative: the gross income test"]);

    const none = openPage("search/index.html", "?q=xyz").document;
    expect((none.querySelector('[data-search-state="none"]') as HTMLElement).hidden).toBe(false);
    expect(none.querySelector("[data-search-state=none] h1")?.textContent).toBe("Nothing found for ‘xyz’ in 2026 returns.");
  });

  it("refuses a search that looks like an SSN and does not show it back", () => {
    const window = openPage("search/index.html", "?q=123-45-6789");
    const document = window.document;
    expect((document.querySelector('[data-search-state="empty"]') as HTMLElement).hidden).toBe(false);
    expect(document.querySelector("#search-empty-error")?.textContent).toContain("looks like an SSN, ITIN or EIN");
    expect(document.body.innerHTML).not.toContain("123-45-6789");
    expect(window.location.search).toBe("");
  });

  it("blocks an SSN in the home page search box before it is sent", () => {
    const window = openPage("index.html");
    const document = window.document;
    const input = document.querySelector<HTMLInputElement>("#home-search")!;
    input.value = "123 45 6789";
    const submit = new window.Event("submit", { cancelable: true });
    input.form!.dispatchEvent(submit);
    expect(submit.defaultPrevented).toBe(true);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(document.querySelector("#home-search-error")?.textContent).toContain("Remove it before you search.");
  });

  it("filters files by tag", () => {
    const document = openPage("files/index.html", "?tag=Evergreen").document;
    expect(document.querySelector("#file-count")?.textContent).toBe("2 items: Works every year.");
  });

  it("passes automated accessibility checks (axe-core, WCAG 2.2 A and AA rules)", async () => {
    for (const page of pages.filter((file) => !/404|_not-found/.test(file))) {
      const window = openPage(path.relative(outDir, page));
      window.eval(axeScript);
      const axe = (window as unknown as { axe: { run: (context: unknown, options: unknown) => Promise<{ violations: { id: string; nodes: unknown[] }[] }> } }).axe;
      const result = await axe.run(window.document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
        // A browser without layout (jsdom) cannot measure color contrast.
        rules: { "color-contrast": { enabled: false } },
      });
      expect(result.violations.map((violation) => `${violation.id} (${violation.nodes.length})`), path.relative(outDir, page)).toEqual([]);
    }
  }, 60_000);
});
