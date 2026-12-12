// Builds public/splashz-kit.html — the flat isometric icon set and the Card.
//   node design/icons-r2/build-kit.cjs
//
// Icons: true 30 degree isometric, one black outline, flat fills, built from
// primitives so every icon shares a camera. SVG, so they theme and stay crisp.
// Card: the five "Design your card" colourways (D57) using the exact
// --card-* gradients from src/app/globals.css, carrying the real Splashz mark
// (the slanted Z with three droplets) instead of a text wordmark.
const fs = require("fs");

/* ------------------------------ isometry -------------------------------- */
const C = Math.cos(Math.PI / 6);   // 0.86603
const S = Math.sin(Math.PI / 6);   // 0.50000
const OX = 60, OY = 76, SC = 1;

const p = (x, y, z) => [OX + (x - y) * C * SC, OY + ((x + y) * S - z) * SC];
const f = (n) => Math.round(n * 100) / 100;
const poly = (pts) => "M" + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L") + "Z";

// A rectangular box. Only the three faces a viewer can see.
function box(x, y, z, a, b, c) {
  return {
    top: poly([p(x, y, z + c), p(x + a, y, z + c), p(x + a, y + b, z + c), p(x, y + b, z + c)]),
    left: poly([p(x, y + b, z + c), p(x + a, y + b, z + c), p(x + a, y + b, z), p(x, y + b, z)]),
    right: poly([p(x + a, y, z + c), p(x + a, y + b, z + c), p(x + a, y + b, z), p(x + a, y, z)]),
  };
}
// A patch lying on a face, for decorating one without redrawing the solid.
const quadZ = (z, x, y, a, b) => poly([p(x, y, z), p(x + a, y, z), p(x + a, y + b, z), p(x, y + b, z)]);
const quadY = (y, x, z, a, c) => poly([p(x, y, z), p(x + a, y, z), p(x + a, y, z + c), p(x, y, z + c)]);
const quadX = (x, y, z, b, c) => poly([p(x, y, z), p(x, y + b, z), p(x, y + b, z + c), p(x, y, z + c)]);

// A disc (coin, cylinder) standing on the xy-plane. A circle of radius r
// projects to an ellipse with rx = r*C*sqrt2 and ry = r*S*sqrt2 (ratio sqrt3).
function disc(cx, cy, z, r, h) {
  const [X, Y] = p(cx, cy, z + h);
  const rx = f(r * C * Math.SQRT2 * SC), ry = f(r * S * Math.SQRT2 * SC);
  const hh = f(h * SC);
  return {
    top: `M${f(X - rx)} ${f(Y)}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0`,
    side: `M${f(X - rx)} ${f(Y)}v${hh}a${rx} ${ry} 0 0 0 ${2 * rx} 0v${-hh}a${rx} ${ry} 0 0 1 ${-2 * rx} 0`,
  };
}
// A ribbon of liquid / a motion arc between two points in space.
function arc(a, b, lift) {
  const [x1, y1] = p(...a), [x2, y2] = p(...b);
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - lift;
  return `M${f(x1)} ${f(y1)}Q${f(mx)} ${f(my)} ${f(x2)} ${f(y2)}`;
}

/* ------------------------------- the set -------------------------------- */
// Each icon returns SVG children. Draw back to front: increasing x+y.
// Classes: s=solid top, l=left face, r=right face, k=stroke-only, n=no fill.

const SOLID = (o, hue) => `
  <path class="f-l ${hue}" d="${o.left}"/>
  <path class="f-r ${hue}" d="${o.right}"/>
  <path class="f-t" d="${o.top}"/>`;
const COIN = (d, hue) => `
  <path class="f-r ${hue}" d="${d.side}"/>
  <path class="f-t" d="${d.top}"/>`;
// A ribbon is drawn twice: a wide ink stroke for the outline, the hue over it.
// Without the second pass every arc reads as a black blob.
const RIB = (d, hue) => `<path class="rib-ink" d="${d}"/><path class="rib s-${hue}" d="${d}"/>`;
// A straight segment between two points in space.
const seg = (a, b) => { const [x1, y1] = p(...a), [x2, y2] = p(...b); return `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`; };
// A downward chevron above an icon: "money arriving", without the vertical
// stem that makes an arrow read as a joystick.
const CHEV = (z) => `<path class="chev" d="${seg([-7, 0, z + 6], [0, 0, z])}"/><path class="chev" d="${seg([7, 0, z + 6], [0, 0, z])}"/>`;

const ICONS = [
  ["scan", "Scan", "cobalt", () => {
    const base = box(-16, -4, 0, 32, 12, 5);
    const panel = box(-13, 0, 5, 26, 3, 24);
    // QR blocks sit on the panel's left face (y = 3), the one facing the viewer.
    const cells = [[-10, 9], [-10, 15], [-3.5, 9], [3, 15], [6.5, 9], [3, 21], [-10, 21], [6.5, 21]];
    const q = cells.map(([x, z]) => `<path class="qr" d="${quadY(3, x, z, 4.2, 4.2)}"/>`).join("");
    // The scan line lies on the panel face, not floating above it.
    return `${SOLID(base, "cobalt")}${SOLID(panel, "bone")}${q}
      <path class="band" d="${quadY(2.9, -13, 16.4, 26, 2.4)}"/>`;
  }],

  ["pay", "Pay", "marigold", () => {
    const l = box(-20, -6, 0, 14, 12, 16);
    const r = box(6, -6, 0, 14, 12, 9);
    const c = disc(13, 0, 9, 5, 2.2);
    return `${SOLID(l, "marigold")}${SOLID(r, "marigold")}
      ${RIB(arc([-13, 0, 17], [13, 0, 13], 15), "chartreuse")}${COIN(c, "chartreuse")}`;
  }],

  ["add", "Add money", "jade", () => {
    // A pile that is growing. The slot-and-floating-coin version read as a
    // tap over a basin -- the silhouette, not the parts.
    const stack = [0, 4.6, 9.2].map((z) => COIN(disc(-4, 0, z, 8.5, 4.6), "jade")).join("");
    const incoming = disc(10, -4, 19, 6.5, 2.8);
    return `${stack}
      ${RIB(arc([26, -16, 32], [10, -4, 22], 7), "chartreuse")}
      ${COIN(incoming, "chartreuse")}`;
  }],

  ["receive", "Receive", "jade", () => {
    // An open tray, so it never reads as the same object as Add money.
    const tray = box(-17, -11, 0, 34, 22, 6);
    const c = disc(0, 0, 6, 6.5, 2.4);
    return `${SOLID(tray, "jade")}<path class="recess" d="${quadZ(6, -13, -8, 26, 16)}"/>
      ${COIN(c, "bone")}${CHEV(21)}`;
  }],

  ["send", "Send", "cobalt", () => {
    const pad = box(-20, -7, 0, 13, 14, 4);
    const plane = poly([p(9, -8, 21), p(21, 0, 16), p(9, 8, 21), p(13, 0, 18)]);
    return `${SOLID(pad, "cobalt")}
      ${RIB(arc([-13, 0, 5], [10, 0, 19], 15), "chartreuse")}
      <path class="f-l chartreuse" d="${plane}"/>`;
  }],

  ["cashout", "Cash out", "coral", () => {
    // A dispenser with its mouth on the front face and the money stacked in
    // it. A coin floating clear of the box read as a hanging tag.
    const b = box(-16, -11, 0, 26, 18, 20);
    const out = [0, 2.6].map((z) => COIN(disc(16, 3, z, 6, 2.6), "bone")).join("");
    return `${SOLID(b, "coral")}<path class="slot" d="${quadX(10, -4, 3, 9, 7)}"/>
      ${out}`;
  }],

  ["earn", "Earn", "chartreuse", () => {
    // Tall step at the back so nothing occludes: heights 22, 15, 8.
    const a = box(-21, -7, 0, 13, 14, 22);
    const b = box(-6, -7, 0, 13, 14, 15);
    const c = box(9, -7, 0, 13, 14, 8);
    const coin = disc(-14, 0, 22, 4.6, 2);
    return `${SOLID(c, "chartreuse")}${SOLID(b, "chartreuse")}${SOLID(a, "chartreuse")}
      ${RIB(arc([15, 0, 10], [-14, 0, 25], 13), "marigold")}${COIN(coin, "marigold")}`;
  }],

  ["swap", "Swap", "violet", () => {
    const l = disc(-11, 0, 0, 8, 13);
    const r = disc(11, 0, 0, 8, 13);
    // The returning ribbon passes behind both discs, so it is drawn first.
    return `${RIB(arc([11, 0, 4], [-11, 0, 4], -13), "marigold")}
      ${COIN(l, "violet")}${COIN(r, "marigold")}
      ${RIB(arc([-11, 0, 15], [11, 0, 15], 13), "violet")}`;
  }],

  ["split", "Split", "violet", () => {
    // One bill, three shares. The fan of ribbons read as a kitchen whisk, so
    // the object is now the thing being divided, not the flow.
    return [-14, -3.5, 7].map((y, i) => {
      const slab = box(-17 + i * 2.5, y, 0, 28, 7, 3);
      const rows = [1.4, 3.8].map((dy) =>
        `<path class="qr" d="${quadZ(3, -13 + i * 2.5, y + dy, 12, 1.4)}"/>`).join("");
      const share = COIN(disc(7 + i * 2.5, y + 3.5, 3, 3.4, 1.7), "chartreuse");
      return SOLID(slab, "violet") + rows + share;
    }).join("");
  }],

  ["card", "Card", "cobalt", () => {
    const c = box(-18, -11, 0, 36, 22, 4);
    return `${SOLID(c, "cobalt")}
      <path class="stripe" d="${quadZ(4, -14, -7, 10, 7)}"/>
      <path class="qr" d="${quadZ(4, -14, 5, 22, 2.6)}"/>`;
  }],

  ["orders", "Orders", "bone", () => {
    const s = box(-13, -17, 0, 26, 32, 3);
    const rows = [[-13, 18], [-6.5, 18], [0, 12], [6.5, 14]]
      .map(([y, w]) => `<path class="qr" d="${quadZ(3, -9, y, w, 2.2)}"/>`).join("");
    const tick = disc(5, 12, 3, 6, 2);
    return `${SOLID(s, "bone")}${rows}${COIN(tick, "jade")}`;
  }],

  ["market", "Market", "marigold", () => {
    const a = box(-17, -5, 0, 9, 10, 10);
    const b = box(-4, -5, 0, 9, 10, 20);
    const c = box(9, -5, 0, 9, 10, 29);
    return `${SOLID(c, "marigold")}${SOLID(b, "marigold")}${SOLID(a, "marigold")}
      ${RIB(arc([-13, 0, 13], [13, 0, 32], 11), "chartreuse")}`;
  }],
];

/* --------------------------------- card --------------------------------- */
// The real mark from design/preview/art/splashz-mark.svg: a slanted bold Z
// with three droplets off its tip. Inline so it takes the card's ink colour.
const MARK = (size, ink = "#fff", drop = "#fff") => `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true" style="display:block"><g fill="${ink}"><path d="M14.67 27.33L73.89 27.33L41.22 42.67L9.56 42.67Z"/><path d="M74.94 27.78C65.53 46.44 48.68 61.81 32.56 77.11L72.56 77.11 67.44 92.11 2.44 92.11C16.37 63.87 46.91 44.4 74.94 27.78Z"/></g><g fill="${drop}"><circle cx="78.67" cy="21.22" r="5.33"/><circle cx="88.22" cy="14.44" r="3.22"/><circle cx="95.56" cy="10" r="2"/></g></svg>`;

// Lifted verbatim from src/app/globals.css so the preview cannot drift.
const CARD_BG = {
  clean: "radial-gradient(70% 90% at 92% 0%, rgba(147,197,253,.95), rgba(147,197,253,0) 60%), radial-gradient(80% 90% at 0% 100%, rgba(45,212,191,.8), rgba(20,184,166,0) 65%), linear-gradient(135deg,#1e40af 0%,#2563eb 48%,#0e7490 100%)",
  electric: "radial-gradient(70% 90% at 95% 0%, rgba(255,95,210,.8), transparent 60%), linear-gradient(135deg,#3a2bff,#7a3cff)",
  lime: "radial-gradient(70% 90% at 92% 0%, rgba(198,243,106,.9), transparent 58%), linear-gradient(135deg,#134236,#0c2f27)",
  midnight: "radial-gradient(80% 90% at 90% 0%, rgba(139,139,255,.7), transparent 60%), linear-gradient(135deg,#17181f,#2a2c3a)",
  coral: "radial-gradient(70% 90% at 92% 0%, rgba(255,179,107,.9), transparent 60%), linear-gradient(135deg,#ff5a4e,#c2304f 55%,#2b1e1a)",
};
const CARD_LABEL = { clean: "Clean", electric: "Electric", lime: "Lime", midnight: "Midnight", coral: "Coral" };
// Lime's droplets need the chartreuse against its dark green; the rest take white.
const DROP = { clean: "#9bc4fd", electric: "#ff5fd2", lime: "#c6f36a", midnight: "#8b8bff", coral: "#ffb36b" };

const cardFront = (key, { nft = false } = {}) => `
<div class="card" style="background:${CARD_BG[key]}">
  <span class="sheen"></span>
  <span class="mark">${MARK(26, "#fff", DROP[key])}<b>splashz</b></span>
  <span class="pill">Sample</span>
  <span class="chip"></span>
  <span class="wave"></span>
  ${nft ? '<span class="nft"></span>' : ""}
  <span class="pan">•••• 4821</span>
  <span class="who">SAMPLE NAME</span>
</div>`;

const cardBack = (key) => `
<div class="card back" style="background:${CARD_BG[key]}">
  <span class="mag"></span>
  <span class="sig"><i>Specimen — not a payment card</i></span>
  <span class="cvv">•••</span>
  <span class="backmark">${MARK(20, "rgba(255,255,255,.85)", "rgba(255,255,255,.85)")}</span>
  <span class="fine">Splashz is a non-custodial interface: it doesn't lend, set rates or hold your assets.</span>
</div>`;

/* --------------------------------- page --------------------------------- */
const iconCards = ICONS.map(([, label, , draw], i) => `
  <figure class="tile" style="--i:${i}">
    <svg class="ico" viewBox="0 0 120 120" role="img" aria-label="${label}">${draw()}</svg>
    <figcaption>${label}</figcaption>
  </figure>`).join("");

const swatches = Object.keys(CARD_BG).map((k, i) => `
  <figure class="cw" style="--i:${i}">
    ${cardFront(k, { nft: k === "electric" })}
    <figcaption>${CARD_LABEL[k]}</figcaption>
  </figure>`).join("");

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Splashz — icons and Card</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{
  --ink:#111317; --page:#F2F3F5; --surface:#fff; --muted:#6B7280; --line:#E3E5E9;
  --bone:#F2EFE6; --cobalt:#2463eb; --cobalt-d:#1945a8;
  --chartreuse:#C8FF32; --chartreuse-d:#93c413;
  --jade:#15B37E; --jade-d:#0b7c56;
  --marigold:#FFB01F; --marigold-d:#c77d08;
  --coral:#FF5A4E; --coral-d:#c2342a;
  --violet:#7B3FE4; --violet-d:#4f21a6;
}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--page);color:var(--ink);font-family:Geist,system-ui,sans-serif;line-height:1.55;-webkit-font-smoothing:antialiased}
.wrap{max-width:1040px;margin:0 auto;padding:46px 18px 120px}
h1{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;font-size:clamp(32px,8vw,60px);line-height:.9;margin:14px 0 10px}
h2{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;font-size:26px;margin:0 0 4px}
.eyebrow{display:inline-block;border:2.5px solid var(--ink);border-radius:999px;padding:5px 13px;background:#fff;font-family:"Geist Mono",monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.lede{max-width:60ch;font-size:16.5px;color:#3A3F47}
section{margin-top:52px}
.head{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:16px;padding-bottom:10px;border-bottom:3px solid var(--ink)}
.head p{font-family:"Geist Mono",monospace;font-size:11.5px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}

/* ---- icons ---- */
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(144px,1fr));gap:14px}
.tile{background:var(--surface);border:3px solid var(--ink);border-radius:20px;padding:10px 10px 12px;box-shadow:5px 6px 0 var(--ink);text-align:center}
.ico{width:100%;height:auto;display:block}
.ico path{stroke:var(--ink);stroke-width:2.4;stroke-linejoin:round;stroke-linecap:round}
.f-t{fill:var(--bone)}
.cobalt.f-l{fill:var(--cobalt)} .cobalt.f-r{fill:var(--cobalt-d)}
.chartreuse.f-l{fill:var(--chartreuse)} .chartreuse.f-r{fill:var(--chartreuse-d)}
.jade.f-l{fill:var(--jade)} .jade.f-r{fill:var(--jade-d)}
.marigold.f-l{fill:var(--marigold)} .marigold.f-r{fill:var(--marigold-d)}
.coral.f-l{fill:var(--coral)} .coral.f-r{fill:var(--coral-d)}
.violet.f-l{fill:var(--violet)} .violet.f-r{fill:var(--violet-d)}
.bone.f-l{fill:var(--bone)} .bone.f-r{fill:#D9D4C4}
.ico .qr{fill:var(--ink);stroke:none}
.ico .stripe{fill:#E7E9EE;stroke-width:2}
.ico .slot{fill:#2A2F38;stroke-width:2.2}
.ico .band{fill:var(--chartreuse);stroke-width:2.2}\n.ico .recess{fill:#0b7c56;stroke-width:2.2}\n.ico .chev{fill:none;stroke:var(--ink);stroke-width:5;stroke-linecap:round}
/* A ribbon is two strokes: ink underneath for the outline, hue over it.
   Both selectors are .ico-prefixed so they outrank the .ico path rule. */
.ico .rib-ink{fill:none;stroke:var(--ink);stroke-width:8.4;stroke-linecap:round}
.ico .rib{fill:none;stroke-width:4.6;stroke-linecap:round}
.ico .tick{fill:none;stroke:var(--ink);stroke-width:3.4;stroke-linecap:round}
.ico .s-chartreuse{stroke:var(--chartreuse)}
.ico .s-marigold{stroke:var(--marigold)}
.ico .s-violet{stroke:#a476f5}
.ico .s-cobalt{stroke:#6f9bf6}
.ico .s-jade{stroke:var(--jade)}
figcaption{font-family:Anton,Impact,sans-serif;text-transform:uppercase;font-size:14.5px;margin-top:4px}

/* ---- card ---- */
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(248px,1fr));gap:18px}
.cw figcaption{margin-top:8px;text-align:center}
.card{position:relative;aspect-ratio:1.586;border-radius:19px;overflow:hidden;color:#fff;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 18px 30px rgba(17,19,23,.22);
  transform:rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));transition:transform .5s cubic-bezier(.22,1,.36,1)}
.cw{perspective:900px}
.sheen{position:absolute;inset:-40%;background:linear-gradient(115deg,transparent 40%,rgba(255,255,255,.28) 50%,transparent 60%);transform:translateX(var(--sx,-10%));transition:transform .5s cubic-bezier(.22,1,.36,1);pointer-events:none}
.mark{position:absolute;left:5.5%;top:9%;display:flex;align-items:center;gap:6px}
.mark b{font-size:clamp(13px,4.6cqw,19px);font-weight:700;letter-spacing:-.04em}
.pill{position:absolute;right:5%;top:10%;background:rgba(0,0,0,.45);border-radius:999px;padding:2px 8px;font-size:11px;font-weight:600}
.chip{position:absolute;left:5.5%;top:41%;width:13%;height:19%;border-radius:6px;background:linear-gradient(135deg,#E5E7EB,#9CA3AF);box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}
.wave{position:absolute;left:22%;top:43%;width:16px;height:16px;border-radius:50%;
  background:radial-gradient(circle at 0 50%,transparent 42%,rgba(255,255,255,.85) 44%,transparent 50%,transparent 58%,rgba(255,255,255,.85) 60%,transparent 66%)}
.nft{position:absolute;right:6%;top:50%;transform:translateY(-50%);width:21%;aspect-ratio:1;border-radius:11px;
  background:conic-gradient(from 210deg,#ffb36b,#ff5fd2,#7a3cff,#2dd4bf,#ffb36b);box-shadow:0 0 0 2px rgba(255,255,255,.3)}
.pan{position:absolute;left:5.5%;bottom:11%;font-size:clamp(11px,3.8cqw,15px);font-weight:500;letter-spacing:.12em;font-variant-numeric:tabular-nums}
.who{position:absolute;right:5.5%;bottom:11%;font-size:clamp(9px,3cqw,12px);opacity:.85}
.card.back .mag{position:absolute;left:0;right:0;top:13%;height:21%;background:rgba(0,0,0,.72)}
.card.back .sig{position:absolute;left:5.5%;right:26%;top:46%;height:19%;background:rgba(255,255,255,.9);border-radius:4px;display:flex;align-items:center;padding:0 8px}
.card.back .sig i{font-size:10px;font-style:italic;color:#444}
.card.back .cvv{position:absolute;right:6%;top:46%;height:19%;display:flex;align-items:center;font-size:12px;letter-spacing:.14em}
.card.back .backmark{position:absolute;right:6%;top:72%}
.card.back .fine{position:absolute;left:5.5%;right:5.5%;bottom:7%;font-size:8.5px;line-height:1.35;opacity:.82}

.banner{display:flex;gap:10px;align-items:flex-start;background:#fff;border:3px solid var(--ink);border-radius:16px;padding:12px 14px;box-shadow:4px 5px 0 var(--ink);margin-bottom:18px;max-width:64ch}
.banner b{display:block;font-size:14.5px}
.banner p{font-size:13.5px;color:#3A3F47}
.note{font-family:"Geist Mono",monospace;font-size:11.5px;color:var(--muted);margin-top:12px;max-width:66ch;line-height:1.6}

/* ---- landing hero arrangement ---- */
.hero{position:relative;background:var(--surface);border:3px solid var(--ink);border-radius:26px;box-shadow:6px 7px 0 var(--ink);
  padding:30px 22px 34px;overflow:hidden;display:grid;gap:22px;grid-template-columns:1fr;align-items:center}
@media(min-width:780px){.hero{grid-template-columns:1.02fr 1fr;padding:42px 28px;gap:26px}}
.hero h3{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;font-size:clamp(26px,5.6vw,42px);line-height:.95;max-width:15ch;position:relative;z-index:3}
.hero p{max-width:38ch;margin-top:10px;color:#3A3F47;position:relative;z-index:3}
/* The fan gets its own grid cell, so it can never sit on top of the copy. */
.fan{position:relative;height:280px}
.fan>div{position:absolute;top:8%;left:20%;width:60%}
.fan .card{box-shadow:0 20px 34px rgba(17,19,23,.28)}
.fan .c1{transform:rotate(-14deg) translate(-30%,7%)}
.fan .c2{transform:rotate(-1deg);z-index:2}
.fan .c3{transform:rotate(12deg) translate(30%,7%);z-index:1}
.hero .glow{position:absolute;right:-10%;top:-34%;width:56%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle,rgba(36,99,235,.16),transparent 68%);z-index:0}

@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
</style></head><body><div class="wrap">

<span class="eyebrow">Splashz &middot; design kit</span>
<h1>Icons and<br>the Card</h1>
<p class="lede">The icon set is true isometric SVG &mdash; one black outline, flat fills, three faces per solid, all on one camera. The Card carries the real Splashz mark, and every colourway uses the exact <code>--card-*</code> gradient already in <code>globals.css</code>.</p>

<section>
  <div class="head"><h2>The icon set</h2><p>${ICONS.length} icons &middot; SVG &middot; themeable</p></div>
  <div class="grid">${iconCards}</div>
  <p class="note">Built from shared primitives (box, disc, face patch, arc) on a single 30&deg; camera, so nothing drifts between icons. Fills are CSS variables, so a theme can recolour the whole set. No brand mark on any icon &mdash; that stays settled.</p>
</section>

<section>
  <div class="head"><h2>The Card</h2><p>D51 &middot; D57 &middot; concept, sample data</p></div>
  <div class="banner">
    <div><b>Concept with sample data. Splashz Card isn't available</b>
    <p>Splashz is a non-custodial interface: it doesn't lend, set rates or hold your assets.</p></div>
  </div>
  <div class="cards">${swatches}</div>
  <p class="note">Five colourways from "Design your card". The mark is the real one &mdash; the slanted Z with its three droplets &mdash; replacing the plain text wordmark the card uses today. The droplets take a per-colourway tint so they stay visible on Lime's dark green. Electric shows the optional NFT slot (D58): right middle, no name, no link.</p>
</section>

<section>
  <div class="head"><h2>Front and back</h2><p>new &middot; the back did not exist</p></div>
  <div class="cards" style="grid-template-columns:repeat(auto-fit,minmax(248px,1fr))">
    <figure class="cw">${cardFront("midnight")}<figcaption>Front</figcaption></figure>
    <figure class="cw">${cardBack("midnight")}<figcaption>Back</figcaption></figure>
  </div>
  <p class="note">The back carries the fine print verbatim and the signature strip reads "Specimen &mdash; not a payment card", so the concept cannot be mistaken for a real one in a screenshot.</p>
</section>

<section>
  <div class="head"><h2>On the landing page</h2><p>hero arrangement</p></div>
  <div class="hero">
    <span class="glow"></span>
    <div class="hero-copy">
      <h3>Your money,<br>in your own wallet</h3>
      <p>Scan the table QR, pay in USDC, and the caf&eacute; is paid in seconds. Splashz never holds your money.</p>
    </div>
    <div class="fan">
      <div class="c1">${cardFront("coral")}</div>
      <div class="c2">${cardFront("clean")}</div>
      <div class="c3">${cardFront("lime")}</div>
    </div>
  </div>
  <p class="note">A three-card fan, the middle one upright. Pure CSS transforms on the same card markup &mdash; no new image assets, and it restyles with the tokens.</p>
</section>

</div>
<script>
  // The sheen and tilt follow the pointer, matching card-art.tsx.
  document.querySelectorAll(".cw .card").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      el.style.setProperty("--rx", (-y * 14).toFixed(2) + "deg");
      el.style.setProperty("--ry", (x * 14).toFixed(2) + "deg");
      el.style.setProperty("--sx", (x * 40).toFixed(1) + "%");
    });
    el.addEventListener("pointerleave", () => {
      el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); el.style.setProperty("--sx", "-10%");
    });
  });
</script>
</body></html>`;

fs.writeFileSync("public/splashz-kit.html", html);
console.log(`public/splashz-kit.html  ${(html.length / 1024).toFixed(1)} KB  ${ICONS.length} icons, ${Object.keys(CARD_BG).length} colourways`);
