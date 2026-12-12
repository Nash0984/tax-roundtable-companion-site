import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: async () => undefined }));
const loadFirestorePublicSiteContent = vi.fn();
vi.mock("./firestore-site-content", () => ({ loadFirestorePublicSiteContent }));

const { forgetCachedPublicContent, loadPublicSiteContent, PUBLIC_CONTENT_REUSE_MS } = await import("./load-site-content");

describe("reusing the public content", () => {
  afterEach(() => {
    forgetCachedPublicContent();
    loadFirestorePublicSiteContent.mockReset();
    delete process.env.SITE_DATA_SOURCE;
  });

  it("reads Firestore once per 15 minutes, however many pages are viewed", async () => {
    process.env.SITE_DATA_SOURCE = "";
    loadFirestorePublicSiteContent.mockResolvedValue({ guides: [] });
    let time = 0;
    for (let view = 0; view < 1_000; view += 1) await loadPublicSiteContent(() => time);
    expect(loadFirestorePublicSiteContent).toHaveBeenCalledTimes(1);
    time = PUBLIC_CONTENT_REUSE_MS;
    await loadPublicSiteContent(() => time);
    expect(loadFirestorePublicSiteContent).toHaveBeenCalledTimes(2);
  });

  it("reads fresh content after a moderator action, and does not reuse a failed read", async () => {
    process.env.SITE_DATA_SOURCE = "";
    loadFirestorePublicSiteContent.mockRejectedValueOnce(new Error("down")).mockResolvedValue({ guides: [] });
    await expect(loadPublicSiteContent(() => 0)).rejects.toThrow("down");
    await loadPublicSiteContent(() => 0);
    forgetCachedPublicContent();
    await loadPublicSiteContent(() => 0);
    expect(loadFirestorePublicSiteContent).toHaveBeenCalledTimes(3);
  });
});
