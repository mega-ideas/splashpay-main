// Builds design/preview/splashz-preview.html from src/splashz-preview.src.html.
// The source keeps two placeholders: __LOGO__ (the mark, inlined as a data URI so the page
// is one file) and __APP_URL__ (where "Open app" points; PREVIEW_APP_URL overrides it).
// The landing page lives at pay.splashz.xyz; the app is wallet.splashz.xyz.
import { readFileSync, writeFileSync } from "node:fs";

const dir = new URL("./", import.meta.url);
const src = readFileSync(new URL("src/splashz-preview.src.html", dir), "utf8");
const mark = readFileSync(new URL("art/splashz-mark.svg", dir), "utf8");
const logo = "data:image/svg+xml;base64," + Buffer.from(mark).toString("base64");
const appUrl = process.env.PREVIEW_APP_URL || "https://wallet.splashz.xyz";

const out = src.replaceAll("__LOGO__", logo).replaceAll("__APP_URL__", appUrl);
writeFileSync(new URL("splashz-preview.html", dir), out);
console.log(`splashz-preview.html: ${(out.length / 1024).toFixed(0)} KB, app link ${appUrl}`);
