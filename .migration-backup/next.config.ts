import path from "node:path";
import type { NextConfig } from "next";

// Two ways to build the same code:
// - The live site (default): a Node server for Cloud Run, using output "standalone".
// - The demo copy (SITE_BUILD_TARGET=static-export): plain HTML files in out/, made
//   from the sample content, so the pages can be opened with no cloud accounts.
const isStaticExport = process.env.SITE_BUILD_TARGET === "static-export";

const nextConfig: NextConfig = {
  output: isStaticExport ? "export" : "standalone",
  // With output "export", distDir is the folder that receives the finished HTML files.
  distDir: isStaticExport ? "out" : ".next",
  trailingSlash: true,
  poweredByHeader: false,
  // File endings pick which files each build uses:
  // - "route.server.ts": server-only route handlers (the demo copy has no server).
  // - "page.live.tsx": pages rendered for each request on the live site.
  // - "page.demo.tsx": pages written out once, at build time, for the demo copy.
  pageExtensions: isStaticExport ? ["tsx", "ts", "demo.tsx"] : ["tsx", "ts", "server.ts", "live.tsx"],
  sassOptions: {
    loadPaths: [path.join(process.cwd(), "node_modules/@uswds/uswds/packages")],
    // USWDS is a dependency. Its own Sass deprecation notices are not ours to fix.
    quietDeps: true,
  },
  images: { unoptimized: true },
};

export default nextConfig;
