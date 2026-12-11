// Builds the Splashz landing page, public/landing/index.html, from
// src/splashz-preview.src.html and copies the art next to it. The source keeps
// three placeholders: __LOGO__ (the mark, inlined as a data URI), __APP_URL__
// (where "Open app" points: the sign-in screen at /welcome, LANDING_APP_URL
// overrides it for a landing hosted apart from the app) and __ART__ (the
// folder the WebP art is served from).
//
//   pnpm landing:build
//
// Next serves /landing from the output through the rewrite in next.config.ts.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = new URL("./", import.meta.url);
const out = new URL("../../public/landing/", dir);
const src = readFileSync(new URL("src/splashz-preview.src.html", dir), "utf8");
const mark = readFileSync(new URL("art/splashz-mark.svg", dir), "utf8");
const logo = "data:image/svg+xml;base64," + Buffer.from(mark).toString("base64");
const appUrl = process.env.LANDING_APP_URL || "/welcome";

const html = src.replaceAll("__LOGO__", logo).replaceAll("__APP_URL__", appUrl).replaceAll("__ART__", "/landing/art");
mkdirSync(out, { recursive: true });
writeFileSync(new URL("index.html", out), html);
cpSync(new URL("art/", dir), new URL("art/", out), { recursive: true });
console.log(`public/landing/index.html: ${(html.length / 1024).toFixed(0)} KB, Open app -> ${appUrl}`);
