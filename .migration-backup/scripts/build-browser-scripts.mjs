// Bundles the two browser scripts into public/, where the site serves them as plain files.
import { build } from "esbuild";

const shared = { bundle: true, minify: true, format: "iife", target: ["es2022"], legalComments: "none", logLevel: "warning" };

await build({ ...shared, entryPoints: ["src/browser/site-behavior.ts"], outfile: "public/site-behavior.js" });
await build({ ...shared, entryPoints: ["src/browser/moderator-sign-in.ts"], outfile: "public/moderator-sign-in.js" });
console.log("Browser scripts built: public/site-behavior.js, public/moderator-sign-in.js");
