import { describe, expect, it } from "vitest";
import { backToModeratorDesk, redirectToSitePage } from "./moderator-requests";

describe("redirects", () => {
  it("send the browser to a path on this site only", () => {
    const response = redirectToSitePage("/errata/?report=sent#report-correction");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/errata/?report=sent#report-correction");
    expect(backToModeratorDesk("file-uploaded").headers.get("location")).toBe("/admin/?result=file-uploaded");
  });

  it.each(["https://example.com/", "//example.com/", "/\\example.com/", "admin/"])("refuse %s", (path) => {
    expect(() => redirectToSitePage(path)).toThrow();
  });
});
