export const OFFLINE_READONLY_API_PATHS = [
  "/api/site/shell",
  "/api/site/figures",
  "/api/site/letters-and-rejects",
  "/api/handouts",
  "/api/site/training",
  "/api/tipped-occupations",
  "/api/immigration-statuses",
] as const;

export const IMMUTABLE_STATIC_PREFIX = "/assets/";

export const STATIC_SHELL_FILES = [
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
] as const;

export type SwRequestClass = "ignore" | "static-asset" | "readonly-api" | "navigation";

const READONLY_API_SET = new Set<string>(OFFLINE_READONLY_API_PATHS);
const STATIC_SHELL_FILE_SET = new Set<string>(STATIC_SHELL_FILES);

function normalizeApiPath(pathname: string): string {
  if (pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

export function classifySwRequest(method: string, pathname: string): SwRequestClass {
  if (method.toUpperCase() !== "GET") return "ignore";
  if (pathname === "/sw.js") return "ignore";

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return READONLY_API_SET.has(normalizeApiPath(pathname)) ? "readonly-api" : "ignore";
  }

  if (pathname.startsWith(IMMUTABLE_STATIC_PREFIX) || STATIC_SHELL_FILE_SET.has(pathname)) {
    return "static-asset";
  }

  const lastSegment = pathname.split("/").pop() ?? "";
  if (pathname === "/" || pathname.endsWith("/") || !lastSegment.includes(".")) {
    return "navigation";
  }

  return "ignore";
}
