import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: async () => undefined }));
const loadStoredPublicSiteContent = vi.fn();
vi.mock("./stored-site-content", () => ({ loadStoredPublicSiteContent }));

const { forgetCachedPublicContent, loadPublicSiteContent, PUBLIC_CONTENT_REUSE_MS } = await import("./load-site-content");

describe("reusing the public content", () => {
  afterEach(() => {
    forgetCachedPublicContent();
    loadStoredPublicSiteContent.mockReset();
    delete process.env.SITE_DATA_SOURCE;
  });

  it("reads Firestore once per 15 minutes, however many pages are viewed", async () => {
    process.env.SITE_DATA_SOURCE = "";
    loadStoredPublicSiteContent.mockResolvedValue({ guides: [] });
    let time = 0;
    for (let view = 0; view < 1_000; view += 1) await loadPublicSiteContent(() => time);
    expect(loadStoredPublicSiteContent).toHaveBeenCalledTimes(1);
    time = PUBLIC_CONTENT_REUSE_MS;
    await loadPublicSiteContent(() => time);
    expect(loadStoredPublicSiteContent).toHaveBeenCalledTimes(2);
  });

  it("reads fresh content after a moderator action, and does not reuse a failed read", async () => {
    process.env.SITE_DATA_SOURCE = "";
    loadStoredPublicSiteContent.mockRejectedValueOnce(new Error("down")).mockResolvedValue({ guides: [] });
    await expect(loadPublicSiteContent(() => 0)).rejects.toThrow("down");
    await loadPublicSiteContent(() => 0);
    forgetCachedPublicContent();
    await loadPublicSiteContent(() => 0);
    expect(loadStoredPublicSiteContent).toHaveBeenCalledTimes(3);
  });
});
