import type { RequestHandler } from "express";
import { createProxyMiddleware } from "http-proxy-middleware";

export const NEON_AUTH_PROXY_PATH = "/api/auth";

/**
 * Resolves the Neon Auth base URL for the active database branch.
 *
 * Precedence:
 * 1. Explicit NEON_AUTH_URL environment variable (trimmed, no trailing slash)
 * 2. Derived from NEON_DATABASE_URL when it targets a Neon Postgres endpoint
 *    (e.g. ep-foo-pooler.c-5.us-east-1.aws.neon.tech/neondb ->
 *     https://ep-foo.neonauth.c-5.us-east-1.aws.neon.tech/neondb/auth)
 */
function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return value.slice(0, end);
}

export function resolveNeonAuthUrl(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const explicit = env.NEON_AUTH_URL?.trim();
  if (explicit) {
    return stripTrailingSlashes(explicit);
  }

  const dbUrl = env.NEON_DATABASE_URL?.trim();
  if (!dbUrl) return null;

  try {
    const parsed = new URL(dbUrl);
    const host = parsed.hostname;
    if (!host.endsWith(".neon.tech")) return null;
    const dotIndex = host.indexOf(".");
    if (dotIndex <= 0) return null;

    const firstLabel = host.slice(0, dotIndex);
    if (!firstLabel.startsWith("ep-")) return null;

    const endpointId = firstLabel.replace(/-pooler$/, "");
    const suffix = host.slice(dotIndex + 1);
    const dbName = parsed.pathname.replace(/^\/+/, "").split("/")[0] || "neondb";

    return `https://${endpointId}.neonauth.${suffix}/${dbName}/auth`;
  } catch {
    return null;
  }
}

export function rewriteSetCookieForFirstParty(
  header: string | string[] | undefined,
  isHttps: boolean,
): string[] | undefined {
  if (!header) return undefined;
  const cookies = Array.isArray(header) ? header : [header];
  return cookies.map((cookie) => {
    let rewritten = cookie.replace(/;\s*Domain=[^;]+/gi, "");
    if (!isHttps) {
      rewritten = rewritten.replace(/;\s*Secure\b/gi, "");
      rewritten = rewritten.replace(/;\s*SameSite=None\b/gi, "; SameSite=Lax");
    }
    return rewritten;
  });
}

export function stripForwardedHostHeaders(proxyReq: {
  removeHeader: (name: string) => void;
}): void {
  proxyReq.removeHeader("x-forwarded-host");
  proxyReq.removeHeader("x-forwarded-port");
  proxyReq.removeHeader("x-forwarded-prefix");
  proxyReq.removeHeader("forwarded");
}

/**
 * Proxies same-origin /api/auth/* requests to the active branch's Neon Auth
 * service so browser session cookies are first-party and no build-time auth
 * URL or external secret key is required.
 *
 * Must be mounted BEFORE express.json().
 */
export function neonAuthProxyMiddleware(): RequestHandler {
  const authUrl = resolveNeonAuthUrl();
  if (!authUrl) {
    return (_req, res) => {
      res.status(503).json({
        error: "AUTH_NOT_CONFIGURED",
        message: "Neon Auth is not configured for this environment.",
      });
    };
  }

  const targetUrl = new URL(authUrl);
  const baseAuthPath = stripTrailingSlashes(targetUrl.pathname);

  return createProxyMiddleware({
    target: targetUrl.origin,
    changeOrigin: true,
    pathRewrite: (path: string) => {
      const stripped = path.replace(new RegExp(`^${NEON_AUTH_PROXY_PATH}`), "");
      return `${baseAuthPath}${stripped.startsWith("/") ? stripped : `/${stripped}`}`;
    },
    on: {
      proxyReq: (proxyReq) => {
        // Reverse proxies (such as Railway) attach x-forwarded-host for the
        // app's public domain, which Neon Auth rejects with INVALID_HOSTNAME.
        stripForwardedHostHeaders(proxyReq);
      },
      proxyRes: (proxyRes, req) => {
        const proto = req.headers["x-forwarded-proto"];
        const isHttps =
          (Array.isArray(proto) ? proto[0] : proto) === "https" ||
          Boolean((req.socket as { encrypted?: boolean } | undefined)?.encrypted);
        const rewritten = rewriteSetCookieForFirstParty(
          proxyRes.headers["set-cookie"],
          isHttps,
        );
        if (rewritten) {
          proxyRes.headers["set-cookie"] = rewritten;
        }
      },
    },
  }) as RequestHandler;
}
