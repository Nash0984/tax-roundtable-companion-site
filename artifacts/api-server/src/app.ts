import fs from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import { getNeonPool } from "@workspace/db/neon";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";
import router from "./routes";
import { logger } from "./lib/logger";
import { apiNotFoundHandler, errorHandler } from "./middlewares/error-handler";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function plainText(value: string): string {
  return value.replace(/`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
}

function replaceMetaContent(html: string, attribute: "name" | "property", key: string, content: string): string {
  const pattern = new RegExp(
    `(<meta\\s+${attribute}="${key}"\\s+content=")[^"]*(")`,
    "i",
  );
  const escapedContent = escapeHtml(content);
  return html.replace(pattern, (_tag, before: string, after: string) => `${before}${escapedContent}${after}`);
}

export function updateGuideMetadata(html: string, title: string, description: string, noIndex: boolean): string {
  const escapedTitle = escapeHtml(title);
  let result = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapedTitle}</title>`);
  result = replaceMetaContent(result, "name", "description", description);
  result = replaceMetaContent(result, "name", "robots", noIndex ? "noindex, nofollow" : "index, follow");
  result = replaceMetaContent(result, "property", "og:title", title);
  result = replaceMetaContent(result, "property", "og:description", description);
  result = replaceMetaContent(result, "name", "twitter:title", title);
  return replaceMetaContent(result, "name", "twitter:description", description);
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

async function currentSiteTitle(): Promise<string> {
  const result = await getNeonPool().query(
    "SELECT value_text FROM site_settings WHERE setting_key = $1 LIMIT 1",
    ["site_title"],
  );
  return String(result.rows[0]?.value_text ?? "");
}

const app: Express = express();

app.disable("x-powered-by");

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});

app.use(
  pinoHttp({
    logger,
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

app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());

app.use(cors({ credentials: true, origin: true }));
app.use(express.json({ limit: "64kb" }));
app.use(express.urlencoded({ extended: true, limit: "64kb" }));

// Resolve the publishable key from the incoming request host so the same
// server can serve multiple Clerk custom domains. Falls back to
// CLERK_PUBLISHABLE_KEY when the host doesn't map to a custom domain.
//
// getClerkProxyHost is shared with clerkProxyMiddleware so that both
// halves of the auth setup agree on which hostname is canonical.
app.use(
  clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  })),
);

app.use("/api", router);
app.use("/api", apiNotFoundHandler);

const staticDir = process.env["STATIC_PUBLIC_DIR"]?.trim();
if (staticDir && fs.existsSync(staticDir)) {
  const resolvedStaticDir = path.resolve(staticDir);
  const indexHtmlPath = path.join(resolvedStaticDir, "index.html");

  app.use(
    "/assets",
    express.static(path.join(resolvedStaticDir, "assets"), {
      maxAge: "1y",
      immutable: true,
    }),
  );

  app.use(
    express.static(resolvedStaticDir, {
      index: false,
      maxAge: "1h",
    }),
  );

  app.get(/^\/(?!api(?:\/|$)).*/, async (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    const pathname = _req.path.replace(/\/+$/, "") || "/";
    let routeHtmlPath: string | undefined;
    const printGuideMatch = pathname.match(/^\/guides\/([^/]+)\/print$/);
    const guideMatch = pathname.match(/^\/guides\/([^/]+)$/);
    if (printGuideMatch) {
      routeHtmlPath = path.join(resolvedStaticDir, "__route-metadata", "print-guide", "index.html");
    } else if (guideMatch) {
      routeHtmlPath = path.join(resolvedStaticDir, "__route-metadata", "guide", "index.html");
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
              updateGuideMetadata(html, metadata.title, metadata.description, Boolean(printGuideMatch)),
            );
            return;
          }
        } catch (error) {
          logger.warn({ error, pathname }, "Could not resolve live guide metadata for the initial HTML");
        }
      } else {
        try {
          const siteTitle = await currentSiteTitle();
          if (siteTitle) {
            const html = fs.readFileSync(safeRouteHtmlPath, "utf8");
            res.type("html").send(updatePageSiteTitle(html, siteTitle));
            return;
          }
        } catch (error) {
          logger.warn({ error, pathname }, "Could not resolve the current site title for the initial HTML");
        }
      }
      res.sendFile(safeRouteHtmlPath);
      return;
    }
    res.sendFile(indexHtmlPath);
  });

  logger.info({ staticDir: resolvedStaticDir }, "Serving static frontend assets");
}

app.use(errorHandler);

export default app;
