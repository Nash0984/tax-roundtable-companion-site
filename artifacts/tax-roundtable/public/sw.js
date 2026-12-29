const STATIC_CACHE = "roundtable-static-v1";
const DATA_CACHE = "roundtable-data-v1";
const PRECACHE_URLS = [
  "/",
  "/manifest.webmanifest",
  "/theme-init.js",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
];
const OFFLINE_READONLY_API_PATHS = new Set([
  "/api/site/shell",
  "/api/site/figures",
  "/api/site/letters-and-rejects",
  "/api/handouts",
  "/api/site/training",
  "/api/tipped-occupations",
  "/api/immigration-statuses",
]);
const IMMUTABLE_STATIC_PREFIX = "/assets/";
const STATIC_SHELL_FILES = new Set([
  "/manifest.webmanifest",
  "/theme-init.js",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
]);

function normalizeApiPath(pathname) {
  if (pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

function classifyRequest(method, pathname) {
  if (method.toUpperCase() !== "GET") return "ignore";
  if (pathname === "/sw.js") return "ignore";

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return OFFLINE_READONLY_API_PATHS.has(normalizeApiPath(pathname)) ? "readonly-api" : "ignore";
  }

  if (pathname.startsWith(IMMUTABLE_STATIC_PREFIX) || STATIC_SHELL_FILES.has(pathname)) {
    return "static-asset";
  }

  const lastSegment = pathname.split("/").pop() || "";
  if (pathname === "/" || pathname.endsWith("/") || !lastSegment.includes(".")) {
    return "navigation";
  }

  return "ignore";
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  const allowed = new Set([STATIC_CACHE, DATA_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !allowed.has(key)).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname === "/sw.js") return;

  const classified = classifyRequest(request.method, url.pathname);
  const isApiPath = url.pathname === "/api" || url.pathname.startsWith("/api/");
  const requestClass = request.mode === "navigate" && !isApiPath ? "navigation" : classified;

  if (requestClass === "ignore") return;

  if (requestClass === "readonly-api") {
    // Network-first: always return server HTTP responses (including 503/500/404) untouched.
    // Only fall back to cached read-only reference data on a true network failure.
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(DATA_CACHE);
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(DATA_CACHE);
          const cached = await cache.match(request);
          if (!cached) return Response.error();
          const headers = new Headers(cached.headers);
          headers.set("X-Roundtable-Offline-Cache", "1");
          return new Response(cached.body, {
            status: cached.status,
            statusText: cached.statusText,
            headers,
          });
        }),
    );
    return;
  }

  if (requestClass === "static-asset") {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          await cache.put(request, response.clone());
        }
        return response;
      }),
    );
    return;
  }

  if (requestClass === "navigation") {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(STATIC_CACHE);
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(STATIC_CACHE);
          return (await cache.match(request)) || (await cache.match("/")) || Response.error();
        }),
    );
  }
});
