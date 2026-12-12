// Generates every Splashz mark colourway from the one real mark, plus a
// preview page.  node design/brand/build-colourways.cjs
//
// The mark is two paths (the Z) and three circles (the droplets). Recolouring
// is a fill swap, so these are exact -- no redraw, no drift, no image model.
// Source geometry: design/preview/art/splashz-mark.svg.
const fs = require("fs");
const path = require("path");
const { chromium } = require("@playwright/test");

const OUT_SVG = "public/brand/marks";
const OUT_PNG = "public/brand/marks";

// Verbatim from design/preview/art/splashz-mark.svg.
const Z_TOP = "M14.67 27.33L73.89 27.33L41.22 42.67L9.56 42.67Z";
const Z_BODY = "M74.94 27.78C65.53 46.44 48.68 61.81 32.56 77.11L72.56 77.11 67.44 92.11 2.44 92.11C16.37 63.87 46.91 44.4 74.94 27.78Z";
const DROPS = [[78.67, 21.22, 5.33], [88.22, 14.44, 3.22], [95.56, 10.0, 2.0]];

const INK = "#0B0F17", BLUE = "#2463EB", WHITE = "#FFFFFF", LIME = "#C6F36A";

// name, Z fill, droplet fill, preview backdrop, what it is for
const WAYS = [
  ["ink-blue", INK, BLUE, "#FFFFFF", "The primary. Light surfaces, the landing page, docs."],
  ["white", WHITE, WHITE, "#2463EB", "One colour. The card, the blue footer, any photo."],
  ["white-blue", WHITE, BLUE, "#0E1013", "Dark surfaces that keep the brand blue."],
  ["white-lime", WHITE, LIME, "#0C2F27", "The Lime theme, where blue droplets disappear."],
  ["white-coral", WHITE, "#FFB36B", "#C2304F", "The Coral theme and the Coral card."],
  ["white-violet", WHITE, "#8B8BFF", "#17181F", "The Midnight theme and the Midnight card."],
  ["blue", BLUE, INK, "#FFFFFF", "Accent-forward, for a quiet light background."],
  ["mono-ink", INK, INK, "#FFFFFF", "One colour. Stamps, faxes, embroidery, favicons."],
  ["mono-white", WHITE, WHITE, "#111317", "One colour knocked out of any dark field."],
];

const svg = (zf, df, size = 100) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="Splashz mark">` +
  `<g fill="${zf}"><path d="${Z_TOP}"/><path d="${Z_BODY}"/></g>` +
  `<g fill="${df}">${DROPS.map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`).join("")}</g></svg>`;

// The app-icon tile: the white mark centred on a blue rounded square.
const tile = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Splashz app icon">` +
  `<rect width="512" height="512" rx="114" fill="${BLUE}"/>` +
  `<g transform="translate(102 102) scale(3.08)" fill="${WHITE}"><path d="${Z_TOP}"/><path d="${Z_BODY}"/>` +
  DROPS.map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`).join("") + `</g></svg>`;

(async () => {
  fs.mkdirSync(OUT_SVG, { recursive: true });
  for (const [name, zf, df] of WAYS) fs.writeFileSync(path.join(OUT_SVG, `${name}.svg`), svg(zf, df, 512));
  fs.writeFileSync(path.join(OUT_SVG, "app-tile.svg"), tile());

  // Cut PNGs at the three sizes the manifest and the app icon want.
  const b = await chromium.launch({ channel: "chrome" });
  const p = await b.newPage();
  await p.goto("about:blank");
  let cut = 0;
  for (const [name, zf, df] of WAYS) {
    for (const size of [128, 256, 512]) {
      const uri = "data:image/svg+xml;base64," + Buffer.from(svg(zf, df, size)).toString("base64");
      const png = await p.evaluate(async ({ u, s }) => {
        const img = new Image(); img.src = u; await img.decode();
        const c = document.createElement("canvas");
        c.width = s; c.height = s;
        c.getContext("2d").drawImage(img, 0, 0, s, s);
        return c.toDataURL("image/png").split(",")[1];
      }, { u: uri, s: size });
      fs.writeFileSync(path.join(OUT_PNG, `${name}-${size}.png`), Buffer.from(png, "base64"));
      cut++;
    }
  }
  await b.close();

  const cards = WAYS.map(([name, zf, df, bg, use]) => `
    <figure class="sw">
      <div class="chip" style="background:${bg}">${svg(zf, df, 68)}</div>
      <figcaption>${name}</figcaption>
      <p class="use">${use}</p>
      <p class="hex">${zf} &middot; ${df}</p>
    </figure>`).join("");

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Splashz &mdash; the mark</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{--ink:#111317;--page:#F2F3F5;--muted:#6B7280}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--page);color:var(--ink);font-family:Geist,system-ui,sans-serif;line-height:1.55;-webkit-font-smoothing:antialiased}
.wrap{max-width:1000px;margin:0 auto;padding:46px 18px 110px}
h1{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;font-size:clamp(32px,8vw,58px);line-height:.9;margin:14px 0 10px}
h2{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;font-size:25px}
.eyebrow{display:inline-block;border:2.5px solid var(--ink);border-radius:999px;padding:5px 13px;background:#fff;font-family:"Geist Mono",monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.lede{max-width:60ch;font-size:16.5px;color:#3A3F47}
section{margin-top:44px}
.head{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:16px;padding-bottom:10px;border-bottom:3px solid var(--ink)}
.head p{font-family:"Geist Mono",monospace;font-size:11.5px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(176px,1fr));gap:14px}
.sw{background:#fff;border:3px solid var(--ink);border-radius:18px;padding:11px;box-shadow:5px 6px 0 var(--ink)}
.chip{border-radius:12px;display:grid;place-items:center;padding:16px 0;border:2px solid rgba(17,19,23,.15)}
figcaption{font-family:"Geist Mono",monospace;font-size:12px;font-weight:500;margin-top:8px}
.use{font-size:12.5px;color:#3A3F47;margin-top:2px;line-height:1.4}
.hex{font-family:"Geist Mono",monospace;font-size:10.5px;color:var(--muted);margin-top:4px}
.sizes{display:flex;align-items:flex-end;gap:22px;flex-wrap:wrap;background:#fff;border:3px solid var(--ink);border-radius:18px;padding:18px;box-shadow:5px 6px 0 var(--ink)}
.sizes figure{text-align:center}
.sizes figcaption{margin-top:6px;color:var(--muted)}
.note{font-family:"Geist Mono",monospace;font-size:11.5px;color:var(--muted);margin-top:12px;max-width:66ch;line-height:1.6}
</style></head><body><div class="wrap">
<span class="eyebrow">Splashz &middot; the mark</span>
<h1>Every colourway<br>of one mark</h1>
<p class="lede">All generated from <code>design/preview/art/splashz-mark.svg</code> by swapping two fills. Identical geometry in every one &mdash; a recolour cannot drift, because nothing is redrawn.</p>

<section>
  <div class="head"><h2>Colourways</h2><p>${WAYS.length} &middot; svg + png at 128/256/512</p></div>
  <div class="grid">${cards}</div>
</section>

<section>
  <div class="head"><h2>Small sizes</h2><p>does it hold</p></div>
  <div class="sizes">
    ${[64, 40, 28, 20, 16].map((s) => `<figure>${svg(INK, BLUE, s)}<figcaption>${s}px</figcaption></figure>`).join("")}
    <figure style="margin-left:14px">${tile().replace('width="512"', 'width="64"').replace("<svg ", '<svg width="64" height="64" ')}<figcaption>app tile</figcaption></figure>
  </div>
  <p class="note">The droplets are the first thing to go. At 20px the smallest one is about one pixel &mdash; that is the size at which the mono variants earn their place.</p>
</section>

</div></body></html>`;
  fs.writeFileSync("public/marks.html", html);
  console.log(`${WAYS.length} colourways + app tile -> ${OUT_SVG}/`);
  console.log(`${cut} PNGs cut (128/256/512 each)`);
  console.log("public/marks.html built");
})();
