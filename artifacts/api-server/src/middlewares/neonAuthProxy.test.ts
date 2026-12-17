import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  resolveNeonAuthUrl,
  rewriteSetCookieForFirstParty,
  stripForwardedHostHeaders,
} from "./neonAuthProxy";

describe("resolveNeonAuthUrl", () => {
  it("uses explicit NEON_AUTH_URL and strips trailing slashes", () => {
    const url = resolveNeonAuthUrl({
      NEON_AUTH_URL: " https://ep-demo.neonauth.c-5.us-east-1.aws.neon.tech/neondb/auth/// ",
      NEON_DATABASE_URL: "postgresql://user:pass@ep-other-pooler.c-5.us-east-1.aws.neon.tech/neondb",
    });
    assert.equal(url, "https://ep-demo.neonauth.c-5.us-east-1.aws.neon.tech/neondb/auth");
  });

  it("derives Neon Auth URL from a pooled NEON_DATABASE_URL", () => {
    const url = resolveNeonAuthUrl({
      NEON_DATABASE_URL:
        "postgresql://user:pass@ep-delicate-glade-amls9gci-pooler.c-5.us-east-1.aws.neon.tech/neondb?sslmode=require",
    });
    assert.equal(
      url,
      "https://ep-delicate-glade-amls9gci.neonauth.c-5.us-east-1.aws.neon.tech/neondb/auth",
    );
  });

  it("derives Neon Auth URL from an unpooled NEON_DATABASE_URL", () => {
    const url = resolveNeonAuthUrl({
      NEON_DATABASE_URL:
        "postgresql://user:pass@ep-morning-snow-ampyiy8y.c-5.us-east-1.aws.neon.tech/customdb",
    });
    assert.equal(
      url,
      "https://ep-morning-snow-ampyiy8y.neonauth.c-5.us-east-1.aws.neon.tech/customdb/auth",
    );
  });

  it("returns null for non-Neon database URLs when NEON_AUTH_URL is unset", () => {
    assert.equal(
      resolveNeonAuthUrl({ NEON_DATABASE_URL: "postgresql://user:pass@localhost:5432/postgres" }),
      null,
    );
    assert.equal(resolveNeonAuthUrl({}), null);
  });
});

describe("rewriteSetCookieForFirstParty", () => {
  it("strips Domain attributes while keeping Secure on HTTPS", () => {
    const result = rewriteSetCookieForFirstParty(
      "better-auth.session_token=abc; Path=/; HttpOnly; Secure; SameSite=None; Domain=ep-demo.neonauth.c-5.us-east-1.aws.neon.tech",
      true,
    );
    assert.deepEqual(result, [
      "better-auth.session_token=abc; Path=/; HttpOnly; Secure; SameSite=None",
    ]);
  });

  it("downgrades Secure and SameSite=None on plain HTTP dev", () => {
    const result = rewriteSetCookieForFirstParty(
      ["better-auth.session_token=abc; Path=/; HttpOnly; Secure; SameSite=None; Domain=example.com"],
      false,
    );
    assert.deepEqual(result, [
      "better-auth.session_token=abc; Path=/; HttpOnly; SameSite=Lax",
    ]);
  });
});

describe("stripForwardedHostHeaders", () => {
  it("removes reverse-proxy host headers rejected by Neon Auth", () => {
    const removed: string[] = [];
    stripForwardedHostHeaders({
      removeHeader(name: string) {
        removed.push(name);
      },
    });
    assert.deepEqual(removed, [
      "x-forwarded-host",
      "x-forwarded-port",
      "x-forwarded-prefix",
      "forwarded",
    ]);
  });
});
