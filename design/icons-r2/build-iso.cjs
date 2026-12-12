// Generates three Splashz icons in true isometric, to the construction rules in
// design/icons-r2/BRIEF.md: 30 degree axes, one uniform black outline, three
// faces (bone top, hue left, hue-dark right), flat fills, no gradients.
const fs = require("fs");

const C = Math.cos(Math.PI / 6); // 0.8660
const S = Math.sin(Math.PI / 6); // 0.5000
const SC = 1;                    // world units -> px
let OX = 60, OY = 70;            // screen origin

const p = (x, y, z) => [OX + (x - y) * C * SC, OY + ((x + y) * S - z) * SC];
const pt = ([a, b]) => `${a.toFixed(2)} ${b.toFixed(2)}`;
const poly = (pts) => `M${pts.map(pt).join("L")}Z`;

// An axis-aligned box: returns its three visible faces, back to front.
function box(x, y, z, a, b, c) {
  const top = [p(x, y, z + c), p(x + a, y, z + c), p(x + a, y + b, z + c), p(x, y + b, z + c)];
  const left = [p(x, y + b, z + c), p(x + a, y + b, z + c), p(x + a, y + b, z), p(x, y + b, z)];
  const right = [p(x + a, y, z + c), p(x + a, y + b, z + c), p(x + a, y + b, z), p(x + a, y, z)];
  return { top: poly(top), left: poly(left), right: poly(right) };
}
const boxSvg = (o, cls = "") =>
  `<path class="f-r ${cls}" d="${o.right}"/><path class="f-l ${cls}" d="${o.left}"/><path class="f-t ${cls}" d="${o.top}"/>`;

// A flat disc lying in the xy plane: isometric circles project to a 1:sqrt(3)
// ellipse, rotated 0 because our axes are symmetric about screen-vertical.
function disc(x, y, z, r, h) {
  const [cx, cy] = p(x, y, z + h);
  const [bx, by] = p(x, y, z);
  const rx = r * Math.SQRT2 * C, ry = r * Math.SQRT2 * S;
  // The side wall: the lower half of the bottom ellipse joined to the upper one.
  const side = `M${(cx - rx).toFixed(2)} ${cy.toFixed(2)}A${rx.toFixed(2)} ${ry.toFixed(2)} 0 0 0 ${(cx + rx).toFixed(2)} ${cy.toFixed(2)}L${(bx + rx).toFixed(2)} ${by.toFixed(2)}A${rx.toFixed(2)} ${ry.toFixed(2)} 0 0 1 ${(bx - rx).toFixed(2)} ${by.toFixed(2)}Z`;
  return { side, cx, cy, rx, ry };
}
const discSvg = (d, cls = "") =>
  `<path class="f-l ${cls}" d="${d.side}"/><ellipse class="f-t ${cls}" cx="${d.cx.toFixed(2)}" cy="${d.cy.toFixed(2)}" rx="${d.rx.toFixed(2)}" ry="${d.ry.toFixed(2)}"/>`;

/* ---------------- EARN: a blob climbing a staircase ----------------------
   Steps descend toward the viewer (tall at the back) so none occludes the one
   behind it. Painter's order is increasing x + y, which is back to front.    */
OX = 26; OY = 58;
const earnSteps = [
  boxSvg(box(0, 0, 0, 21, 21, 44)),
  boxSvg(box(21, 0, 0, 21, 21, 29)),
  boxSvg(box(42, 0, 0, 21, 21, 14)),
].join("");
const climbFrom = p(52, 10, 20), climbTo = p(10, 10, 50);
const earn =
  `${earnSteps}<circle class="liq climb" r="7" cx="${climbFrom[0].toFixed(2)}" cy="${climbFrom[1].toFixed(2)}"` +
  ` style="--dx:${(climbTo[0] - climbFrom[0]).toFixed(2)}px;--dy:${(climbTo[1] - climbFrom[1]).toFixed(2)}px"/>`;

/* ---------------- PAY: a coin in one side, a different coin out ----------
   The block carries an inset slot on its top face so the transformation has
   somewhere to happen.                                                      */
OX = 50; OY = 64;
const payBase = boxSvg(box(0, 0, 0, 34, 24, 16));
const slot = `<path class="slot" d="${box(7, 7, 0, 20, 10, 16).top}"/>`;
const coinIn = discSvg(disc(-24, 7, 26, 8.5, 5));
const coinOut = discSvg(disc(40, 7, 26, 8.5, 5), "liq");
const pay = `${payBase}${slot}<g class="in">${coinIn}</g><g class="out">${coinOut}</g>`;

/* ---------------- SEND: a liquid arc leaping between two platforms -------
   The arc is drawn twice: a fat ink stroke, then a thinner hue stroke over
   it, so it reads as an outlined liquid ribbon rather than a wire.          */
OX = 32; OY = 62;
const padA = boxSvg(box(0, 0, 0, 20, 20, 10));
const padB = boxSvg(box(44, 0, 0, 20, 20, 10));
const a0 = p(10, 10, 14), a1 = p(32, 10, 62), a2 = p(54, 10, 14);
const arcD = `M${pt(a0)}Q${pt(a1)} ${pt(a2)}`;
const arc = `<path class="arc-ink" d="${arcD}"/><path class="arc-hue" d="${arcD}"/>`;
const blob =
  `<circle class="liq blobdot" r="6" cx="${a0[0].toFixed(2)}" cy="${a0[1].toFixed(2)}"` +
  ` style="--hx:${((a1[0] - a0[0]) * 0.9).toFixed(2)}px;--hy:${(a1[1] - a0[1] + 14).toFixed(2)}px;--ex:${(a2[0] - a0[0]).toFixed(2)}px;--ey:${(a2[1] - a0[1]).toFixed(2)}px"/>`;
const send = `${padA}${padB}<g class="draw">${arc}</g>${blob}`;

/* ------------------------------- the page -------------------------------- */
const icon = (inner, hue) =>
  `<svg class="ico ${hue}" viewBox="0 0 120 110" role="img" aria-hidden="true">${inner}</svg>`;

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Splashz icons — isometric test</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{--bone:#F2EFE6;--ink:#111111;
  --marigold:#FFB01F;--marigold-d:#D4870B;
  --jade:#15B37E;--jade-d:#0C7E58;
  --uv:#6A3BE4;--uv-d:#4A26A8;}
*{box-sizing:border-box;margin:0;padding:0}
body{background:#CFCFCF;color:var(--ink);font-family:Geist,system-ui,sans-serif;line-height:1.5;-webkit-font-smoothing:antialiased}
.wrap{max-width:900px;margin:0 auto;padding:52px 20px 90px}
h1{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;font-size:clamp(32px,8vw,60px);line-height:.92;margin:16px 0 12px}
.eyebrow{display:inline-block;border:2.5px solid var(--ink);border-radius:999px;padding:6px 14px;background:#fff;font-family:"Geist Mono",monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.lede{max-width:52ch;font-size:17px;margin-bottom:34px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:18px}
.card{background:#fff;border:3px solid var(--ink);border-radius:22px;padding:18px;box-shadow:5px 6px 0 var(--ink)}
.stage{height:180px;display:grid;place-items:center;background:#CFCFCF;border-radius:14px;margin-bottom:12px}
.ico{width:180px;height:165px;display:block;overflow:visible}
.nm{font-family:Anton,Impact,sans-serif;text-transform:uppercase;font-size:19px}
.vb{font-family:"Geist Mono",monospace;font-size:10.5px;color:#5B554C;letter-spacing:.04em}
.sizes{display:flex;align-items:flex-end;gap:22px;flex-wrap:wrap;background:#fff;border:3px solid var(--ink);border-radius:22px;padding:20px;box-shadow:5px 6px 0 var(--ink);margin-top:18px}
.sz{text-align:center}.sz .cap{font-family:"Geist Mono",monospace;font-size:10px;color:#5B554C;margin-top:6px}

/* the whole lighting model: which face you see, nothing more */
.ico path,.ico ellipse,.ico circle{stroke:var(--ink);stroke-width:2.6;stroke-linejoin:round}
.f-t{fill:var(--bone)}
.marigold .f-l{fill:var(--marigold)} .marigold .f-r{fill:var(--marigold-d)}
.jade .f-l{fill:var(--jade)}         .jade .f-r{fill:var(--jade-d)}
.uv .f-l{fill:var(--uv)}             .uv .f-r{fill:var(--uv-d)}
.marigold .liq.f-t,.marigold .liq{fill:var(--marigold)}
.jade .liq.f-t,.jade .liq{fill:var(--jade)}
.uv .liq.f-t,.uv .liq{fill:var(--uv)}
.jade .liq.f-r{fill:var(--jade-d)} .marigold .liq.f-r{fill:var(--marigold-d)} .uv .liq.f-r{fill:var(--uv-d)}
.ico .arc-ink{fill:none;stroke:var(--ink);stroke-width:13;stroke-linecap:round}
.ico .arc-hue{fill:none;stroke-width:7.4;stroke-linecap:round}
.marigold .arc-hue{stroke:var(--marigold)} .jade .arc-hue{stroke:var(--jade)} .uv .arc-hue{stroke:var(--uv)}
.ico .slot{fill:#2B2B2B}

@keyframes climb{0%,10%{transform:translate(0,0)}52%{transform:translate(var(--dx),calc(var(--dy) - 9px))}66%,100%{transform:translate(var(--dx),var(--dy))}}
@keyframes cin{0%,6%{transform:translateX(-30px);opacity:0}20%{opacity:1}46%{transform:translateX(0);opacity:1}54%,100%{transform:translateX(0);opacity:0}}
@keyframes cout{0%,54%{transform:translateX(-22px);opacity:0}62%{opacity:1}92%,100%{transform:translateX(0);opacity:1}}
@keyframes draw{0%,10%{stroke-dashoffset:150}58%,100%{stroke-dashoffset:0}}
@keyframes hop{0%,10%{transform:translate(0,0)}34%{transform:translate(var(--hx),var(--hy))}58%,100%{transform:translate(var(--ex),var(--ey))}}
.climb{animation:climb 2.6s cubic-bezier(.34,1.46,.44,1) infinite}
.in{animation:cin 2.6s cubic-bezier(.65,.05,.2,1) infinite}
.out{animation:cout 2.6s cubic-bezier(.34,1.46,.44,1) infinite}
.draw .arc-ink,.draw .arc-hue{stroke-dasharray:150;animation:draw 2.6s cubic-bezier(.65,.05,.2,1) infinite}
.blobdot{animation:hop 2.6s cubic-bezier(.45,.05,.3,1) infinite}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.draw .arc-ink,.draw .arc-hue{stroke-dashoffset:0}}
</style></head><body><div class="wrap">
<span class="eyebrow">Splashz &middot; isometric test</span>
<h1>Built, not<br>generated</h1>
<p class="lede">Three icons drawn to the reference sheet&rsquo;s construction: true 30&deg; isometric, one uniform black outline, bone top face, hue left, hue darkened right. Flat fills only. Each shows money changing form, and animates that change. The isometric geometry is computed, so the axes and stroke weight are identical across all three &mdash; which is the part eight separate image generations will not give you.</p>
<div class="grid">
  <div class="card"><div class="stage">${icon(earn, "jade")}</div><div class="nm">Earn</div><div class="vb">the level rises up the steps</div></div>
  <div class="card"><div class="stage">${icon(pay, "marigold")}</div><div class="nm">Pay</div><div class="vb">one coin in, another out</div></div>
  <div class="card"><div class="stage">${icon(send, "marigold")}</div><div class="nm">Send</div><div class="vb">it leaps the gap</div></div>
</div>
<div class="sizes">
  ${[128, 64, 44, 28].map((s) => `<div class="sz"><svg class="ico jade" viewBox="0 0 120 110" style="width:${s}px;height:${Math.round(s * 0.92)}px">${earn}</svg><div class="cap">${s} px</div></div>`).join("")}
  <div class="sz" style="flex:1;min-width:190px"><div class="vb" style="text-align:left;line-height:1.6">Holds its shape down to about 44&nbsp;px.<br>Below that the three faces merge &mdash; the nav would use a simplified single-face variant.</div></div>
</div>
</div></body></html>`;

fs.writeFileSync("public/icons-iso.html", html);
console.log("public/icons-iso.html", (html.length / 1024).toFixed(1), "KB");
