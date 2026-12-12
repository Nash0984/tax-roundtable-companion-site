import { describe, expect, it } from "vitest";
import { findOutsideLoads, makeLinksRelative, relativeLink, removeNextRuntime } from "./demo-export-html.mjs";

describe("demo copy HTML changes", () => {
  it("turns site links into relative links that end in index.html", () => {
    expect(relativeLink("/", 0)).toBe("./index.html");
    expect(relativeLink("/guides/?topic=x&year=all", 0)).toBe("./guides/index.html?topic=x&year=all");
    expect(relativeLink("/errata/#report-correction", 2)).toBe("../../errata/index.html#report-correction");
    expect(relativeLink("/_next/static/chunks/a.css", 1)).toBe("../_next/static/chunks/a.css");
    expect(makeLinksRelative('<a href="/files/">x</a><a href="https://irs.gov/">y</a><a href="//cdn.example/x">z</a>', 1)).toBe(
      '<a href="../files/index.html">x</a><a href="https://irs.gov/">y</a><a href="//cdn.example/x">z</a>',
    );
  });

  it("removes the Next.js runtime but keeps the site's own scripts", () => {
    const html =
      '<link rel="preload" as="script" fetchPriority="low" href="/_next/static/chunks/a.js"/><script src="/_next/static/chunks/a.js" async=""></script>' +
      "<script>(self.__next_f=self.__next_f||[]).push([0])</script><script>self.__next_f.push([1,\"x\"])</script>" +
      "<script>document.documentElement.classList.add('js')</script><script src=\"/site-behavior.js\" defer=\"\"></script>";
    expect(removeNextRuntime(html)).toBe("<script>document.documentElement.classList.add('js')</script><script src=\"/site-behavior.js\" defer=\"\"></script>");
  });

  it("allows Google Fonts and reports any other outside load", () => {
    const html =
      '<link rel="preconnect" href="https://fonts.gstatic.com"/><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Public+Sans"/>' +
      '<script src="https://cdn.example.com/x.js"></script><a href="https://www.irs.gov/">IRS</a>';
    expect(findOutsideLoads(html)).toEqual(["cdn.example.com/x.js"]);
  });
});
