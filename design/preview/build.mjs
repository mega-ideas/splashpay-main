// Builds the Splashz landing page, public/landing/index.html.
//
//   pnpm landing:build
//
// The live source is src/splashz-blueprint.src.html — the Blueprint design
// (handoff/DESIGN.md: architectural isometric, hard ink outlines and offset
// shadows). Its artwork is the Blueprint illustration set already served from
// public/splashz/blueprint, built by design/blueprint/build-assets.cjs.
//
// The first landing, src/splashz-preview.src.html, is still here and still
// builds: LANDING_SRC=splashz-preview pnpm landing:build. It draws its art
// from design/preview/art, which this script copies to public/landing/art.
//
// Placeholders in either source: __APP_URL__ (where every app link goes: the
// sign-in screen at /sign-in; LANDING_APP_URL overrides it for a landing
// hosted apart from the app, which is the case in production - the app has a
// host of its own and Privy keeps its session per origin, so the link has to
// name that host or the visitor signs in on the wrong one), __ART__ (the
// folder the artwork is served from)
// and __LOGO__ (the mark as a data URI, used by the first landing only).
//
// Next serves /landing from the output through the rewrite in next.config.ts.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = new URL("./", import.meta.url);
const out = new URL("../../public/landing/", dir);

// The one variable file covers weights 100-900, so the landing needs no font
// CDN: no third-party request, and no reflow when a fallback is swapped out.
const GEIST = "../../node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2";

const SOURCES = {
  "splashz-blueprint": { art: "/splashz/blueprint", copyArt: false, font: true },
  "splashz-preview": { art: "/landing/art", copyArt: true },
};

const name = process.env.LANDING_SRC || "splashz-blueprint";
const source = SOURCES[name];
if (!source) {
  console.error(`Unknown LANDING_SRC "${name}". One of: ${Object.keys(SOURCES).join(", ")}`);
  process.exit(1);
}

const src = readFileSync(new URL(`src/${name}.src.html`, dir), "utf8");
const mark = readFileSync(new URL("art/splashz-mark.svg", dir), "utf8");
const logo = "data:image/svg+xml;base64," + Buffer.from(mark).toString("base64");
const appUrl = process.env.LANDING_APP_URL || "/sign-in";

let html = src.replaceAll("__LOGO__", logo).replaceAll("__APP_URL__", appUrl).replaceAll("__ART__", source.art);

// Every <img> needs the artwork's real width and height, or the browser
// reserves the wrong box and the page jumps as the art loads. Hand-written
// numbers drift the moment an asset is re-trimmed, so take them from the map
// that build-assets.cjs generates and leave the source HTML free to guess.
let fixed = 0;
if (!source.copyArt) {
  const map = readFileSync(new URL("../../src/lib/blueprint-assets.ts", dir), "utf8");
  const size = new Map();
  for (const m of map.matchAll(/"([a-z0-9-]+)":\s*\{\s*src:[^,]+,\s*w:\s*(\d+),\s*h:\s*(\d+)/g)) {
    size.set(m[1], { w: Number(m[2]), h: Number(m[3]) });
  }
  html = html.replace(
    new RegExp(`(<img\\b[^>]*?${source.art.replaceAll("/", "\\/")}\\/([a-z0-9-]+)\\.webp[^>]*?)width="(\\d+)" height="(\\d+)"`, "g"),
    (whole, head, slug, w, h) => {
      const a = size.get(slug);
      if (!a) return whole;
      if (a.w !== Number(w) || a.h !== Number(h)) fixed++;
      return `${head}width="${a.w}" height="${a.h}"`;
    },
  );
}
// A card swaps its still for an animated GIF on hover, but only some of the
// artwork was ever delivered animated: the rest is a PNG and build-assets.cjs
// rightly emits no GIF for it. A data-gif pointing at a file that was never
// built costs a 404 on every hover, so drop the attribute instead of trusting
// the source HTML - same reason the sizes above are taken from the map.
let dropped = 0;
html = html.replace(/\s+data-gif="([^"]+)"/g, (whole, url) => {
  if (existsSync(new URL(`../../public${url}`, dir))) return whole;
  dropped++;
  return "";
});

mkdirSync(out, { recursive: true });
writeFileSync(new URL("index.html", out), html);
if (source.copyArt) cpSync(new URL("art/", dir), new URL("art/", out), { recursive: true });
if (source.font) copyFileSync(new URL(GEIST, dir), new URL("geist-variable.woff2", out));

console.log(
  `public/landing/index.html: ${name}, ${(html.length / 1024).toFixed(0)} KB, art from ${source.art}, app links -> ${appUrl}`
  + (fixed ? `, ${fixed} image size${fixed === 1 ? "" : "s"} corrected from the asset map` : "")
  + (dropped ? `, ${dropped} data-gif dropped (no animated art built)` : ""),
);
