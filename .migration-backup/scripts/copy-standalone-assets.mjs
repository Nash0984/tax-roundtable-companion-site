// Next.js's standalone server does not copy public/ and .next/static/ by itself
// (see the Next.js "output: standalone" docs). This copies them so "npm start" works locally.
// The Dockerfile does the same copy for the container.
import { cpSync, existsSync } from "node:fs";

if (existsSync(".next/standalone")) {
  cpSync("public", ".next/standalone/public", { recursive: true });
  cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
  console.log("Copied public/ and .next/static/ into .next/standalone/.");
}
