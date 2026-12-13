// Builds the demo copy of the site: plain HTML files in out/, made from the sample content.
// Open it with no cloud accounts, from any folder or web address (for example a sub-path such
// as https://example.org/roundtable-preview/), or straight from disk.
//
// After Next.js writes out/, this script:
// 1. removes the Next.js client runtime (the demo pages are plain HTML plus site-behavior.js),
// 2. turns every link that starts with "/" into a relative link that ends in index.html,
// 3. checks that no page loads anything from another website except Google Fonts.

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { makeLinksRelative, removeNextRuntime, findOutsideLoads } from "./demo-export-html.mjs";

const root = process.cwd();
const outDir = path.join(root, "out");
const environment = { ...process.env, SITE_BUILD_TARGET: "static-export", SITE_DATA_SOURCE: "sample", NEXT_TELEMETRY_DISABLED: "1" };

execFileSync(process.execPath, ["scripts/build-browser-scripts.mjs"], { stdio: "inherit", env: environment });
rmSync(outDir, { recursive: true, force: true });
execFileSync(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "build"], { stdio: "inherit", env: environment });

const walk = (folder) =>
  readdirSync(folder).flatMap((name) => {
    const full = path.join(folder, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

// The demo copy has no server and no client-side routing, so these files are not needed.
rmSync(path.join(outDir, "moderator-sign-in.js"), { force: true });
for (const file of walk(outDir)) {
  const isNextScript = file.startsWith(path.join(outDir, "_next")) && file.endsWith(".js");
  if (isNextScript || file.endsWith(".txt")) rmSync(file);
}

const problems = [];
let pages = 0;
for (const file of walk(outDir).filter((name) => name.endsWith(".html"))) {
  const relativeFolder = path.relative(outDir, path.dirname(file));
  const depth = relativeFolder === "" ? 0 : relativeFolder.split(path.sep).length;
  const html = makeLinksRelative(removeNextRuntime(readFileSync(file, "utf8")), depth);
  writeFileSync(file, html);
  pages += 1;
  for (const load of findOutsideLoads(html)) problems.push(`${path.relative(outDir, file)} loads ${load}`);
}

if (problems.length > 0) {
  console.error(`The demo copy loads files from outside:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log(`Demo copy ready: ${pages} pages in out/. Serve it with "npm run serve:demo", or open out/index.html.`);
