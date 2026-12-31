import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import compression from "compression";
import helmet from "helmet";
import cors from "cors";
import pinoHttp from "pino-http";
import { rateLimit } from "express-rate-limit";
import { getNeonPool } from "@workspace/db/neon";
import {
  NEON_AUTH_PROXY_PATH,
  neonAuthProxyMiddleware,
} from "./middlewares/neonAuthProxy";
import router from "./routes";
import healthRouter from "./routes/health";
import { logger } from "./lib/logger";
import { apiNotFoundHandler, errorHandler } from "./middlewares/error-handler";
import { readCachedSiteTitle, writeCachedSiteTitle } from "./lib/site-title-cache";
import { plainText, stripTrailingSlashes } from "./lib/text-utils";
import { buildSitemapXml, sitemapOrigin, type SitemapEntry } from "./lib/sitemap";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function replaceMetaContent(html: string, attribute: "name" | "property", key: string, content: string): string {
  const pattern = new RegExp(
    `(<meta\\s+${attribute}="${key}"\\s+content=")[^"]*(")`,
    "i",
  );
  const escapedContent = escapeHtml(content);
  return html.replace(pattern, (_tag, before: string, after: string) => `${before}${escapedContent}${after}`);
}

const CANONICAL_ORIGIN = "https://tax-roundtable.cloud.run";

function canonicalUrlForPath(pathname: string): string {
  const trimmed = pathname.trim().replace(/^\/+|\/+$/g, "");
  if (!trimmed) return `${CANONICAL_ORIGIN}/`;
  const url = new URL(`/${trimmed}/`, CANONICAL_ORIGIN);
  return `${CANONICAL_ORIGIN}${url.pathname}`;
}

function replaceLinkHref(html: string, rel: string, href: string): string {
  const pattern = new RegExp(`(<link\\s+rel="${rel}"\\s+href=")[^"]*(")`, "i");
  const escapedHref = escapeHtml(href);
  return html.replace(pattern, (_tag, before: string, after: string) => `${before}${escapedHref}${after}`);
}

export function updatePageCanonical(html: string, canonicalUrl: string): string {
  const result = replaceLinkHref(html, "canonical", canonicalUrl);
  return replaceMetaContent(result, "property", "og:url", canonicalUrl);
}

export function updateGuideMetadata(
  html: string,
  title: string,
  description: string,
  noIndex: boolean,
  canonicalUrl?: string,
): string {
  const escapedTitle = escapeHtml(title);
  let result = html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapedTitle}</title>`);
  result = replaceMetaContent(result, "name", "description", description);
  result = replaceMetaContent(result, "name", "robots", noIndex ? "noindex, nofollow" : "index, follow");
  result = replaceMetaContent(result, "property", "og:title", title);
  result = replaceMetaContent(result, "property", "og:description", description);
  result = replaceMetaContent(result, "name", "twitter:title", title);
  result = replaceMetaContent(result, "name", "twitter:description", description);
  return canonicalUrl ? updatePageCanonical(result, canonicalUrl) : result;
}

export function updatePageSiteTitle(html: string, siteTitle: string): string {
  if (!siteTitle) return html;
  const existingTitle = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  const separatorIndex = existingTitle.lastIndexOf(" | ");
  const pageTitle = separatorIndex >= 0
    ? existingTitle.slice(0, separatorIndex)
    : siteTitle;
  const title = pageTitle === siteTitle ? pageTitle : `${pageTitle} | ${siteTitle}`;
  const escapedTitle = escapeHtml(title);
  let result = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapedTitle}</title>`);
  result = replaceMetaContent(result, "property", "og:title", title);
  return replaceMetaContent(result, "name", "twitter:title", title);
}

export function metadataFromGuideRow(
  row: Record<string, unknown>,
  isPrintPage: boolean,
): { title: string; description: string } {
  const siteTitle = String(row.site_title ?? "");
  const guideTitle = plainText(String(row.title ?? ""));
  const pageTitle = isPrintPage ? `Print: ${guideTitle}` : guideTitle;
  const title = !siteTitle || pageTitle === siteTitle
    ? pageTitle
    : `${pageTitle} | ${siteTitle}`;
  return {
    title,
    description: plainText(String(row.summary ?? "")),
  };
}

export function metadataFromHandoutRow(
  row: Record<string, unknown>,
): { title: string; description: string } {
  const siteTitle = String(row.site_title ?? "");
  const handoutTitle = plainText(String(row.title ?? ""));
  const title = !siteTitle || handoutTitle === siteTitle
    ? handoutTitle
    : `${handoutTitle} | ${siteTitle}`;
  return {
    title,
    description: plainText(String(row.summary ?? "")),
  };
}

async function guideMetadata(slug: string, isPrintPage: boolean): Promise<{ title: string; description: string } | null> {
  const result = await getNeonPool().query(
    `SELECT guide.title, guide.summary,
            COALESCE((SELECT value_text FROM site_settings WHERE setting_key = 'site_title'), '') AS site_title
     FROM guides AS guide
     WHERE guide.slug = $1 AND guide.status = 'published'
     LIMIT 1`,
    [slug],
  );
  const row = result.rows[0];
  if (!row) return null;
  return metadataFromGuideRow(row, isPrintPage);
}

async function handoutMetadata(id: string): Promise<{ title: string; description: string } | null> {
  const result = await getNeonPool().query(
    `SELECT h.title, h.summary,
            COALESCE((SELECT value_text FROM site_settings WHERE setting_key = 'site_title'), '') AS site_title
     FROM handouts AS h
     WHERE h.id = $1 AND h.is_active = true
     LIMIT 1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) return null;
  return metadataFromHandoutRow(row);
}

async function currentSiteTitle(): Promise<string> {
  const cached = readCachedSiteTitle();
  if (cached !== null) return cached;
  const result = await getNeonPool().query(
    "SELECT value_text FROM site_settings WHERE setting_key = $1 LIMIT 1",
    ["site_title"],
  );
  const title = String(result.rows[0]?.value_text ?? "");
  writeCachedSiteTitle(title);
  return title;
}

export function isAllowedCorsOrigin(origin: string | undefined): boolean {
  if (!origin) return true;

  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const normalized = parsed.origin.toLowerCase();
  const allowed = new Set<string>(["https://tax-roundtable.cloud.run"]);

  const explicit = process.env["CORS_ALLOWED_ORIGINS"] ?? "";
  for (const item of explicit.split(",")) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    try {
      allowed.add(new URL(trimmed).origin.toLowerCase());
    } catch {
      // Ignore malformed entries
    }
  }

  if (allowed.has(normalized)) return true;

  if (process.env["NODE_ENV"] !== "production") {
    const hostname = parsed.hostname.toLowerCase();
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return true;
    }
  }

  return false;
}

const app: Express = express();

app.set("trust proxy", 1);

app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "https://accounts.google.com/gsi/client",
          "https://apis.google.com",
        ],
        styleSrc: [
          "'self'",
          "'unsafe-inline'",
          "https://accounts.google.com/gsi/style",
        ],
        fontSrc: ["'self'", "data:"],
        imgSrc: ["'self'", "data:", "https:"],
        mediaSrc: ["'self'"],
        workerSrc: ["'self'"],
        connectSrc: [
          "'self'",
          "https://accounts.google.com/gsi/",
          "https://*.googleapis.com",
          "https://identitytoolkit.googleapis.com",
          "https://securetoken.googleapis.com",
          "https://www.googleapis.com",
        ],
        frameSrc: [
          "'self'",
          "https://accounts.google.com/gsi/",
          "https://*.firebaseapp.com",
        ],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        ...(process.env["NODE_ENV"] === "production" ? {} : { upgradeInsecureRequests: null }),
      },
    },
  }),
);

app.use(
  compression({
    filter(req, res) {
      if (req.headers.accept?.includes("text/event-stream")) {
        return false;
      }
      return compression.filter(req, res);
    },
  }),
);

app.disable("x-powered-by");

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
  );
  next();
});

app.use(
  pinoHttp({
    logger,
    genReqId(req, res) {
      const incoming = req.headers["x-request-id"];
      const raw = Array.isArray(incoming) ? incoming[0] : incoming;
      const safe =
        typeof raw === "string" && /^[A-Za-z0-9._-]{4,128}$/.test(raw.trim())
          ? raw.trim()
          : randomUUID();
      res.setHeader("X-Request-Id", safe);
      return safe;
    },
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: true,
  legacyHeaders: false,
});

const pageRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1500,
  standardHeaders: true,
  legacyHeaders: false,
});

app.get("/api/auth/config", apiRateLimiter, (_req, res) => {
  const apiKey = process.env["FIREBASE_WEB_API_KEY"]?.trim();
  const projectId =
    process.env["FIREBASE_PROJECT_ID"]?.trim() ||
    process.env["GOOGLE_CLOUD_PROJECT"]?.trim();
  const authDomain =
    process.env["FIREBASE_AUTH_DOMAIN"]?.trim() ||
    (projectId ? `${projectId}.firebaseapp.com` : "");
  const appId = process.env["FIREBASE_APP_ID"]?.trim() || "";
  const storageBucket =
    process.env["FIREBASE_STORAGE_BUCKET"]?.trim() ||
    (projectId ? `${projectId}.firebasestorage.app` : "");
  const messagingSenderId = process.env["FIREBASE_MESSAGING_SENDER_ID"]?.trim() || "";

  if (!apiKey || !projectId || !appId) {
    res.status(503).json({
      error: "Firebase authentication is not configured on this server.",
      code: "AUTH_NOT_CONFIGURED",
    });
    return;
  }

  res.setHeader("Cache-Control", "public, max-age=300");
  res.json({
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
  });
});

app.use(NEON_AUTH_PROXY_PATH, apiRateLimiter, neonAuthProxyMiddleware());

app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      callback(null, isAllowedCorsOrigin(origin));
    },
  }),
);
app.use(express.json({ limit: "64kb" }));
app.use(express.urlencoded({ extended: true, limit: "64kb" }));

app.use(healthRouter);
app.use("/api", healthRouter);
app.use("/api", apiRateLimiter);
app.use("/api", router);
app.use("/api", apiNotFoundHandler);

const SHA256_FINGERPRINT_PATTERN = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/;

export function buildAndroidAssetLinks(rawFingerprints?: string) {
  const validFingerprints = (rawFingerprints ?? "")
    .split(",")
    .map((entry) => entry.trim().toUpperCase())
    .filter((entry) => SHA256_FINGERPRINT_PATTERN.test(entry));
  if (validFingerprints.length === 0) return [];
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "com.taxroundtable.mobile",
        sha256_cert_fingerprints: validFingerprints,
      },
    },
  ];
}

app.get("/.well-known/assetlinks.json", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.json(buildAndroidAssetLinks(process.env["ANDROID_APP_SHA256_CERT_FINGERPRINTS"]));
});

export function buildSecurityTxt(expiresIso = "2027-12-31T23:59:59Z"): string {
  return [
    "Contact: https://github.com/Nash0984/tax-roundtable-companion-site/security/advisories/new",
    "Policy: https://github.com/Nash0984/tax-roundtable-companion-site/blob/main/SECURITY.md",
    "Canonical: https://tax-roundtable.cloud.run/.well-known/security.txt",
    "Preferred-Languages: en, es",
    `Expires: ${expiresIso}`,
    "",
  ].join("\n");
}

app.get("/.well-known/security.txt", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.type("text/plain; charset=utf-8").send(buildSecurityTxt());
});

const staticDir = process.env["STATIC_PUBLIC_DIR"]?.trim();
if (staticDir && fs.existsSync(staticDir)) {
  const resolvedStaticDir = path.resolve(staticDir);
  const indexHtmlPath = path.join(resolvedStaticDir, "index.html");
  const indexablePathsFile = path.join(resolvedStaticDir, "__route-metadata", "indexable-paths.json");

  app.get("/sitemap.xml", pageRateLimiter, async (req, res) => {
    const origin = sitemapOrigin(req.get("host"));
    if (!origin) {
      res.status(400).type("text/plain").send("Invalid host");
      return;
    }
    try {
      const staticPaths: unknown = fs.existsSync(indexablePathsFile)
        ? JSON.parse(fs.readFileSync(indexablePathsFile, "utf8"))
        : [];
      const pool = getNeonPool();
      const [guides, handouts] = await Promise.all([
        pool.query(
          `SELECT slug, to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS last_modified
           FROM guides WHERE status = 'published' ORDER BY slug`,
        ),
        pool.query(
          `SELECT id, to_char(reviewed_on, 'YYYY-MM-DD') AS last_modified
           FROM handouts WHERE is_active = true ORDER BY sort_order ASC, id ASC`,
        ),
      ]);
      const entries: SitemapEntry[] = [
        ...(Array.isArray(staticPaths) ? staticPaths.filter((p): p is string => typeof p === "string") : [])
          .map((p) => ({ path: p })),
        ...guides.rows.map((row) => ({
          path: `/guides/${encodeURIComponent(String(row.slug))}`,
          lastModified: row.last_modified ? String(row.last_modified) : null,
        })),
        ...handouts.rows.map((row) => ({
          path: `/handouts/${encodeURIComponent(String(row.id))}`,
          lastModified: row.last_modified ? String(row.last_modified) : null,
        })),
      ];
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.type("application/xml").send(buildSitemapXml(origin, entries));
    } catch (error) {
      logger.warn({ error }, "Could not build sitemap.xml");
      res.status(503).type("text/plain").send("Sitemap is temporarily unavailable.");
    }
  });

  app.use(
    "/assets",
    express.static(path.join(resolvedStaticDir, "assets"), {
      maxAge: "1y",
      immutable: true,
    }),
  );

  app.get("/sw.js", pageRateLimiter, (_req, res) => {
    const swPath = path.join(resolvedStaticDir, "sw.js");
    if (!fs.existsSync(swPath)) {
      res.status(404).type("text/plain").send("Not found");
      return;
    }
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Service-Worker-Allowed", "/");
    res.type("application/javascript").sendFile(swPath);
  });

  app.use(
    express.static(resolvedStaticDir, {
      index: false,
      maxAge: "1h",
    }),
  );

  app.get(/^\/(?!api(?:\/|$)).*/, pageRateLimiter, async (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    const pathname = stripTrailingSlashes(_req.path) || "/";
    const canonicalUrl = canonicalUrlForPath(pathname);
    let routeHtmlPath: string | undefined;
    const printGuideMatch = pathname.match(/^\/guides\/([^/]+)\/print$/);
    const guideMatch = pathname.match(/^\/guides\/([^/]+)$/);
    const handoutMatch = pathname.match(/^\/handouts\/([^/]+)$/);
    if (printGuideMatch) {
      routeHtmlPath = path.join(resolvedStaticDir, "__route-metadata", "print-guide", "index.html");
    } else if (guideMatch) {
      routeHtmlPath = path.join(resolvedStaticDir, "__route-metadata", "guide", "index.html");
    } else if (handoutMatch) {
      routeHtmlPath = path.join(resolvedStaticDir, "__route-metadata", "handout", "index.html");
    } else if (!pathname.includes("..") && !pathname.includes("\\")) {
      routeHtmlPath = path.join(resolvedStaticDir, pathname.replace(/^\/+/, ""), "index.html");
    }
    const safeRouteHtmlPath = routeHtmlPath && path.resolve(routeHtmlPath);
    if (
      safeRouteHtmlPath &&
      safeRouteHtmlPath.startsWith(`${resolvedStaticDir}${path.sep}`) &&
      fs.existsSync(safeRouteHtmlPath)
    ) {
      if (printGuideMatch || guideMatch) {
        try {
          const metadata = await guideMetadata(
            decodeURIComponent((printGuideMatch ?? guideMatch)?.[1] ?? ""),
            Boolean(printGuideMatch),
          );
          if (metadata) {
            const html = fs.readFileSync(safeRouteHtmlPath, "utf8");
            res.type("html").send(
              updateGuideMetadata(html, metadata.title, metadata.description, Boolean(printGuideMatch), canonicalUrl),
            );
            return;
          }
        } catch (error) {
          logger.warn({ error, pathname }, "Could not resolve live guide metadata for the initial HTML");
        }
      } else if (handoutMatch) {
        try {
          const metadata = await handoutMetadata(decodeURIComponent(handoutMatch[1] ?? ""));
          if (metadata) {
            const html = fs.readFileSync(safeRouteHtmlPath, "utf8");
            res.type("html").send(
              updateGuideMetadata(html, metadata.title, metadata.description, false, canonicalUrl),
            );
            return;
          }
        } catch (error) {
          logger.warn({ error, pathname }, "Could not resolve live handout metadata for the initial HTML");
        }
      } else {
        try {
          const siteTitle = await currentSiteTitle();
          if (siteTitle) {
            const html = fs.readFileSync(safeRouteHtmlPath, "utf8");
            res.type("html").send(updatePageCanonical(updatePageSiteTitle(html, siteTitle), canonicalUrl));
            return;
          }
        } catch (error) {
          logger.warn({ error, pathname }, "Could not resolve the current site title for the initial HTML");
        }
      }
      const fallbackHtml = fs.readFileSync(safeRouteHtmlPath, "utf8");
      res.type("html").send(updatePageCanonical(fallbackHtml, canonicalUrl));
      return;
    }
    const indexHtml = fs.readFileSync(indexHtmlPath, "utf8");
    res.type("html").send(updatePageCanonical(indexHtml, canonicalUrl));
  });

  logger.info({ staticDir: resolvedStaticDir }, "Serving static frontend assets");
}

app.use(errorHandler);

export default app;
