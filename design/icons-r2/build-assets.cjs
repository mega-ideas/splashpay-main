// Turns generated icon PNGs into shippable WebP, and rebuilds the motion page
// around whatever exists so far.
//
//   1. Drop the PNGs from ChatGPT into design/icons-r2/assets/raw/
//      Name them: scan, pay, swap, earn, send, receive, split, cash-out
//   2. node design/icons-r2/build-assets.cjs
//
// Works with one file or all eight, so you can generate Scan first, see it in
// place, and keep going. Trims transparent margin, re-encodes to WebP at 2x
// the display size, and writes public/icons-3d/ plus public/icons-set.html.
const fs = require("fs");
const path = require("path");
const { chromium } = require("@playwright/test");

const RAW = "design/icons-r2/assets/raw";
const OUT = "public/icons-3d";
const DISPLAY = 256;             // the largest size an icon is shown at
const TARGET = DISPLAY * 2;      // 2x for retina
const QUALITY = 0.9;

// Order and labels come from section 5 of BRIEF.md.
const SET = [
  ["scan", "Scan", "a blade of liquid through an arch"],
  ["pay", "Pay", "one arc, ring to ring"],
  ["swap", "Swap", "it enters one hue, leaves another"],
  ["earn", "Earn", "the level rises, a drop lands"],
  ["send", "Send", "launched, with a ribbon behind"],
  ["receive", "Receive", "pouring in, pooling below"],
  ["split", "Split", "one stream becomes three"],
  ["cash-out", "Cash out", "down through the aperture, gone"],
];

(async () => {
  fs.mkdirSync(RAW, { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });

  const present = SET.filter(([slug]) =>
    fs.existsSync(path.join(RAW, slug + ".png")) || fs.existsSync(path.join(RAW, slug + ".webp")));

  if (!present.length) {
    console.log(`No assets yet. Drop PNGs into ${RAW}/ named:`);
    console.log("  " + SET.map((s) => s[0] + ".png").join("  "));
    console.log("Then run this again. One file is enough to start.");
  }

  const b = await chromium.launch({ channel: "chrome" });
  const p = await b.newPage();
  await p.goto("about:blank");

  const built = [];
  for (const [slug, label, caption] of present) {
    const src = fs.existsSync(path.join(RAW, slug + ".png"))
      ? path.join(RAW, slug + ".png") : path.join(RAW, slug + ".webp");
    const buf = fs.readFileSync(src);
    const uri = `data:image/${src.endsWith(".png") ? "png" : "webp"};base64,` + buf.toString("base64");

    const r = await p.evaluate(async ({ u, target, q }) => {
      const img = new Image(); img.src = u; await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0);

      // Trim fully transparent margin so every icon is framed the same way.
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0, opaque = 0;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        if (d[(y * c.width + x) * 4 + 3] > 8) {
          opaque++;
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
      const hadAlpha = opaque < c.width * c.height * 0.985;
      if (!hadAlpha) { x0 = 0; y0 = 0; x1 = c.width - 1; y1 = c.height - 1; }
      const w = x1 - x0 + 1, h = y1 - y0 + 1;

      const scale = Math.min(1, target / Math.max(w, h));
      const t = document.createElement("canvas");
      t.width = Math.round(w * scale); t.height = Math.round(h * scale);
      const tg = t.getContext("2d");
      tg.imageSmoothingQuality = "high";
      tg.drawImage(c, x0, y0, w, h, 0, 0, t.width, t.height);
      return { data: t.toDataURL("image/webp", q).split(",")[1], w: t.width, h: t.height, hadAlpha, srcW: img.width };
    }, { u: uri, target: TARGET, q: QUALITY });

    const out = Buffer.from(r.data, "base64");
    fs.writeFileSync(path.join(OUT, slug + ".webp"), out);
    built.push({ slug, label, caption, ...r, kb: +(out.length / 1024).toFixed(0), inKb: +(buf.length / 1024).toFixed(0) });
    console.log(
      `${slug.padEnd(10)} ${String(r.srcW).padStart(4)}px -> ${r.w}x${r.h}  ${String(buf.length / 1024 | 0).padStart(4)} KB -> ${(out.length / 1024).toFixed(0)} KB` +
      (r.hadAlpha ? "" : "   ** no transparency — regenerate with a transparent background **"));
  }
  await b.close();

  if (built.length) {
    const total = built.reduce((a, x) => a + x.kb, 0);
    console.log(`\n${built.length}/8 built, ${total} KB total, ${(total / built.length).toFixed(0)} KB average.`);
  }

  /* ------------------------- rebuild the motion page ----------------------- */
  const missing = SET.filter((s) => !built.find((b2) => b2.slug === s[0]));
  const tiles = built.map((x, i) => `
    <figure class="tile" style="--i:${i}">
      <div class="art"><img src="/icons-3d/${x.slug}.webp" width="${x.w}" height="${x.h}" alt=""></div>
      <figcaption>${x.label}</figcaption>
      <p class="cap">${x.caption}</p>
    </figure>`).join("");
  const gaps = missing.map((m, i) => `
    <figure class="tile gap" style="--i:${built.length + i}">
      <div class="art"><span>not yet</span></div>
      <figcaption>${m[1]}</figcaption>
      <p class="cap">${m[2]}</p>
    </figure>`).join("");

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Splashz — the icon set</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{--bone:#F4F1E8;--ink:#2E1A33;--chartreuse:#C8FF32}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bone);color:var(--ink);font-family:Geist,system-ui,sans-serif;line-height:1.5;-webkit-font-smoothing:antialiased}
.wrap{max-width:1000px;margin:0 auto;padding:52px 20px 100px}
h1{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;font-size:clamp(34px,8vw,64px);line-height:.9;margin:16px 0 12px}
.eyebrow{display:inline-block;border:2.5px solid var(--ink);border-radius:999px;padding:6px 14px;background:#fff;font-family:"Geist Mono",monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.lede{max-width:58ch;font-size:17px;margin-bottom:22px}
.bar{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:22px;align-items:center}
button{font:inherit;font-weight:600;font-size:14px;border:3px solid var(--ink);background:#fff;color:var(--ink);border-radius:999px;padding:9px 16px;cursor:pointer;box-shadow:3px 4px 0 var(--ink)}
button:active{transform:translate(2px,3px);box-shadow:1px 1px 0 var(--ink)}
button.on{background:var(--chartreuse)}
.count{font-family:"Geist Mono",monospace;font-size:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:16px}
.tile{background:#fff;border:3px solid var(--ink);border-radius:22px;padding:14px;box-shadow:5px 6px 0 var(--ink);text-align:center;perspective:620px}
.art{height:136px;display:grid;place-items:center}
.tile img{max-width:100%;max-height:130px;height:auto;display:block;
  animation:float 5.2s ease-in-out infinite;animation-delay:calc(var(--i) * -.62s);
  transition:transform .42s cubic-bezier(.34,1.46,.44,1),filter .42s ease}
.tile:hover img{transform:rotate3d(1,-.6,0,15deg) scale(1.1);filter:drop-shadow(0 10px 14px rgba(46,26,51,.26))}
figcaption{font-family:Anton,Impact,sans-serif;text-transform:uppercase;font-size:17px;margin-top:6px}
.cap{font-family:"Geist Mono",monospace;font-size:10px;color:#6D5F72;line-height:1.45;margin-top:2px}
.gap{border-style:dashed;box-shadow:none;opacity:.55}
.gap .art span{font-family:"Geist Mono",monospace;font-size:11px;color:#8A7D8F;border:2px dashed #BBB0BF;border-radius:12px;padding:10px 14px}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
@keyframes popin{from{opacity:0;transform:translateY(16px) scale(.86)}to{opacity:1;transform:none}}
.mount .tile{animation:popin .52s cubic-bezier(.34,1.46,.44,1) both;animation-delay:calc(var(--i) * .06s)}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style></head><body><div class="wrap">
<span class="eyebrow">Splashz &middot; the icon set</span>
<h1>${built.length} of 8</h1>
<p class="lede">Real assets, trimmed and re-encoded to WebP at ${TARGET}&nbsp;px, with the tier&nbsp;1 motion layer on them &mdash; float out of phase, stagger on mount, tilt on hover. Rerun <code>build-assets.cjs</code> after each new icon lands.</p>
<div class="bar">
  <button id="replay">Replay the entrance</button>
  <button id="toggle">Pause the float</button>
  <span class="count">${built.length ? built.reduce((a, x) => a + x.kb, 0) + " KB total" : "drop PNGs into assets/raw"}</span>
</div>
<div class="grid mount" id="grid">${tiles}${gaps}</div>
<script>
  const grid = document.getElementById("grid");
  document.getElementById("replay").onclick = () => {
    grid.classList.remove("mount"); void grid.offsetWidth; grid.classList.add("mount");
  };
  const t = document.getElementById("toggle");
  t.onclick = () => {
    const off = grid.dataset.off === "1";
    grid.dataset.off = off ? "0" : "1";
    grid.querySelectorAll("img").forEach((i) => { i.style.animationPlayState = off ? "running" : "paused"; });
    t.textContent = off ? "Pause the float" : "Resume the float";
    t.classList.toggle("on", !off);
  };
</script>
</div></body></html>`;
  fs.writeFileSync("public/icons-set.html", html);
  console.log(`public/icons-set.html rebuilt (${built.length} real, ${missing.length} placeholders).`);
})();
