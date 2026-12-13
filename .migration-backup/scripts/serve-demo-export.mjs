// Serves the demo copy from a sub-path, to show that its relative links work anywhere.
// Usage: npm run serve:demo  (then open http://localhost:4173/roundtable-preview/)
// Uses only Node's built-in modules.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";

const outDir = path.resolve("out");
const subPath = "/roundtable-preview/";
const port = Number(process.env.PORT ?? 4173);
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  if (!url.pathname.startsWith(subPath)) {
    response.writeHead(302, { Location: subPath }).end();
    return;
  }
  let requested;
  try {
    requested = decodeURIComponent(url.pathname.slice(subPath.length));
  } catch {
    return void response.writeHead(400).end();
  }
  let file = path.resolve(outDir, `.${path.sep}${requested}`);
  // Only files inside out/ are served. path.relative catches "..", and also a sibling folder
  // such as out-old/ that a plain startsWith(outDir) check would let through.
  const inside = path.relative(outDir, file);
  if (inside.startsWith("..") || path.isAbsolute(inside)) return void response.writeHead(403).end();
  if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!existsSync(file)) file = path.join(outDir, "404.html");
  response.writeHead(file.endsWith("404.html") && !url.pathname.endsWith("404.html") ? 404 : 200, {
    "Content-Type": types[path.extname(file)] ?? "application/octet-stream",
  });
  createReadStream(file).pipe(response);
}).listen(port, () => console.log(`Demo copy: http://localhost:${port}${subPath}`));
