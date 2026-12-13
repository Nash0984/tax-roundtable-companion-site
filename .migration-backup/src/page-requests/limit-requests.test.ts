import { describe, expect, it } from "vitest";
import { RequestLimiter, senderAddress } from "./limit-requests";

describe("limiting form posts", () => {
  it("allows a few posts from one address, then waits for the window to pass", () => {
    let time = 0;
    const limiter = new RequestLimiter({ perAddress: 2, overall: 100, windowMs: 1_000 }, () => time);
    expect([limiter.allow("a"), limiter.allow("a"), limiter.allow("a")]).toEqual([true, true, false]);
    expect(limiter.allow("b")).toBe(true);
    time = 1_000;
    expect(limiter.allow("a")).toBe(true);
  });

  it("caps everyone together, so many addresses cannot use up the free allowances", () => {
    const limiter = new RequestLimiter({ perAddress: 5, overall: 3, windowMs: 1_000 }, () => 0);
    expect(["a", "b", "c", "d"].map((address) => limiter.allow(address))).toEqual([true, true, true, false]);
  });

  it("uses the last forwarded address, which the sender cannot fake", () => {
    const request = new Request("https://example.org/", { headers: { "x-forwarded-for": "1.2.3.4, 203.0.113.9" } });
    expect(senderAddress(request)).toBe("203.0.113.9");
    expect(senderAddress(new Request("https://example.org/"))).toBe("unknown");
  });
});
