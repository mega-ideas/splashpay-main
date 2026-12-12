// Turns the Splashz Blueprint delivery (82 numbered assets, rounds 01-09) into
// the shippable set the app and the landing page use.
//
//   1. Extract Splashz_Blueprint_Complete.zip somewhere outside the repo.
//   2. BLUEPRINT_PKG=/path/to/Splashz_Blueprint_Complete node design/blueprint/build-assets.cjs
//
// It trims the transparent margin off every PNG, re-encodes to WebP at the size
// that asset is actually displayed at, copies the approved marks as SVG, copies
// the GIFs that are small enough to ship, and writes src/lib/blueprint-assets.ts
// with the stable name -> path + intrinsic size map. Nothing reads a round
// folder at runtime: the slug is the stable ID.
//
// The masters are not committed. This script's output is.
const fs = require("fs");
const path = require("path");
const { chromium } = require("@playwright/test");

const PKG = process.env.BLUEPRINT_PKG
  || "C:/Users/SKYHANDSOME/AppData/Local/Temp/claude/s/056368026468/scratchpad/blueprint/Splashz_Blueprint_Complete";
const OUT = "public/splashz/blueprint";
const MAP = "src/lib/blueprint-assets.ts";

// A GIF above this ships as a still only: MOTION.md asks for no heavy preload,
// and the component falls back to the still when there is no animated source.
const GIF_MAX_KB = 520;

// kind -> the longest edge we encode to. Each is about 2x the largest size the
// asset is drawn at, so it stays sharp on a phone without shipping 1254px art.
const TARGET = { icon: 384, scene: 1024, screen: 640, small: 440 };
const QUALITY = { icon: 0.86, scene: 0.82, screen: 0.84, small: 0.86 };

// [slug, round, file stem, kind, label]
const SET = [
  // Actions and features (rounds 1-2)
  ["scan", 1, "01-scan", "icon", "Scan"],
  ["pay", 1, "02-pay", "icon", "Pay"],
  ["add-money", 1, "03-add-money", "icon", "Add money"],
  ["receive", 1, "04-receive", "icon", "Receive"],
  ["send", 1, "05-send", "icon", "Send"],
  ["cash-out", 1, "06-cash-out", "icon", "Cash out"],
  ["earn", 1, "07-earn", "icon", "Earn"],
  ["swap", 1, "08-swap", "icon", "Swap"],
  ["split", 1, "09-split", "icon", "Split the table"],
  ["card", 1, "10-card", "icon", "Card"],
  ["orders", 2, "11-orders", "icon", "Orders"],
  ["market", 2, "12-market", "icon", "Market"],
  ["transfer", 2, "13-transfer", "icon", "Transfer"],
  ["savings", 2, "14-savings", "icon", "Savings"],
  ["invoice", 2, "15-invoice", "icon", "Invoice"],
  ["history", 2, "16-history", "icon", "History"],
  ["bills", 2, "17-bills", "icon", "Bills"],
  ["security", 2, "18-security", "icon", "Security"],
  ["rewards", 2, "19-rewards", "icon", "Rewards"],
  ["settings", 2, "20-settings", "icon", "Settings"],

  // Earn and invest (round 3)
  ["funds", 3, "21-shariah-funds", "icon", "Funds"],
  ["spot", 3, "22-spot-trading", "icon", "Spot"],
  ["btc", 3, "23-btc-trading", "icon", "Bitcoin"],
  ["etf", 3, "24-etf-investing", "icon", "ETF"],
  ["stablecoin-earn", 3, "25-stablecoin-earn", "icon", "Stablecoin earn"],
  ["trade-with-zeke", 3, "26-trade-with-zeke", "icon", "Trade with Zeke"],
  ["portfolio", 3, "27-portfolio-performance", "icon", "Portfolio"],
  ["watchlist", 3, "28-watchlist", "icon", "Watchlist"],
  ["investment-review", 3, "29-investment-review", "icon", "Investment review"],
  ["risk", 3, "30-risk-disclosure", "icon", "Risk disclosure"],

  // Zeke (round 4)
  ["zeke-hero", 4, "31-zeke-mascot-hero", "icon", "Zeke"],
  ["zeke-chat", 4, "32-zeke-chat-bubble", "icon", "Zeke chat"],
  ["zeke-listening", 4, "33-zeke-listening", "icon", "Zeke listening"],
  ["zeke-thinking", 4, "34-zeke-thinking", "icon", "Zeke thinking"],
  ["zeke-success", 4, "35-zeke-success", "icon", "Zeke success"],
  ["zeke-warning", 4, "36-zeke-warning", "icon", "Zeke warning"],
  ["zeke-trading", 4, "37-zeke-trading-helper", "icon", "Zeke trading helper"],
  ["zeke-earn", 4, "38-zeke-earn-helper", "icon", "Zeke earn helper"],
  ["zeke-onboarding", 4, "39-zeke-onboarding-helper", "icon", "Zeke onboarding"],
  ["zeke-empty", 4, "40-zeke-empty-state", "icon", "Nothing here yet"],

  // Landing scenes (rounds 5 and 7)
  ["hero", 5, "41-main-hero", "scene", "The Splashz wallet"],
  ["step-scan", 5, "43-scan-scene", "scene", "Scan the table QR"],
  ["step-order", 5, "44-bill-scene", "scene", "Check the bill"],
  ["step-approve", 5, "45-approve-scene", "scene", "Approve the payment"],
  ["step-done", 5, "46-done-scene", "scene", "Payment confirmed"],
  ["scene-earn", 5, "47-earn-scene", "scene", "Earn"],
  ["scene-invest", 5, "48-shariah-trading-scene", "scene", "Invest"],
  ["scene-card", 5, "49-card-customization", "scene", "Design your card"],
  ["scene-zeke", 5, "50-zeke-feature", "scene", "Zeke"],
  ["scene-merchant", 7, "61-merchant-cafe", "scene", "A cafe counter"],
  ["scene-self-custody", 7, "65-self-custody", "scene", "Your keys, your money"],
  ["scene-light", 7, "67-light-mode", "scene", "Light"],
  ["scene-dark", 7, "68-dark-mode", "scene", "Dark"],
  ["scene-wallet", 7, "70-consumer-wallet", "scene", "The wallet"],

  // Screen illustrations (round 6)
  ["screen-home", 6, "51-home-balance", "screen", "Home"],
  ["screen-earn", 6, "52-earn-screen", "screen", "Earn"],
  ["screen-funds", 6, "53-shariah-funds-screen", "screen", "Funds"],
  ["screen-etf", 6, "54-etf-screen", "screen", "ETF"],
  ["screen-spot", 6, "55-spot-screen", "screen", "Spot"],
  ["screen-trade", 6, "56-trade-screen", "screen", "Trade"],
  ["screen-card", 6, "57-card-screen", "screen", "Card"],
  ["screen-theme", 6, "58-theme-switcher", "screen", "Theme"],
  ["screen-history", 6, "59-history-screen", "screen", "History"],
  ["screen-security", 6, "60-security-screen", "screen", "Security"],

  // Small native-size scenes (round 7)
  ["bill-split", 7, "62-bill-split", "small", "Split the bill"],
  ["social-payment", 7, "63-social-payment", "small", "Pay a friend"],
  ["borderless", 7, "64-borderless-transfer", "small", "Across borders"],
  ["theme-switching", 7, "66-theme-switching", "small", "Switch the look"],
];

// Approved marks, copied as SVG, never re-encoded. DESIGN.md section 1 locks
// the consumer mark to the angular Z with no dots (74).
const MARKS = [
  ["mark", 8, "74-consumer-z-no-dots", "The Splashz Z"],
  ["wordmark", 8, "76-wordmark", "Splashz"],
  ["app-icon", 8, "77-app-icon", "The app icon"],
  ["card-lockup", 8, "78-card-lockup", "Splashz, in white"],
  ["ribbon", 8, "79-fluid-ribbon", "Ribbon"],
  ["accents", 8, "80-decorative-accents", "Accents"],
];

// A second delivery (12 Dec 2026), lifted out of the interactive wallet
// preview the owner handed over. Where a slug appears here as well as in SET
// above, this render wins: the owner picked these over the round-01..09 ones.
// Masters live in design/blueprint/raw, which .gitignore keeps out of the
// repo, exactly like the round folders. Only the encoded output is committed.
//
// Left out of the delivery on purpose: three mascot pieces whose character is
// not our Zeke (two robots and a blue blob), a panda with no counterpart, and
// a wallet whose card carries the retired swoosh wordmark.
const PREVIEW_DIR = process.env.PREVIEW_PKG || "design/blueprint/raw";

// [slug, kind, label]. A slug not in SET is new art; the rest replace.
const PREVIEW = [
  ["add-money", "icon", "Add money"],
  ["receive", "icon", "Receive"],
  ["send", "icon", "Send"],
  ["settings", "icon", "Settings"],
  ["earn", "icon", "Earn"],
  ["market", "icon", "Market"],
  ["card", "icon", "Card"],
  ["spot", "icon", "Spot"],
  ["funds", "icon", "Funds"],
  ["etf", "icon", "ETF"],
  ["scan", "icon", "Scan"],
  ["pay", "icon", "Pay"],
  ["security", "icon", "Security"],
  ["cash-out", "icon", "Cash out"],
  ["swap", "icon", "Swap"],
  ["portfolio", "icon", "Portfolio"],
  ["investment-review", "icon", "Investment review"],
  ["orders", "icon", "Orders"],
  ["transfer", "icon", "Transfer"],
  ["invoice", "icon", "Invoice"],
  ["history", "icon", "History"],
  ["bills", "icon", "Bills"],
  ["rewards", "icon", "Rewards"],
  ["bill-split", "small", "Split the bill"],
  ["scene-merchant", "scene", "A cafe counter"],
  // New slugs, with nothing in SET to replace.
  ["approved", "icon", "Approved"],
  ["theme-picker", "icon", "Pick a theme"],
];

const round = (n) => `assets/round-0${n}`;
const kb = (n) => Math.round(n / 1024);

(async () => {
  if (!fs.existsSync(PKG)) {
    console.error(`Blueprint package not found: ${PKG}`);
    console.error("Set BLUEPRINT_PKG to the extracted Splashz_Blueprint_Complete folder.");
    process.exit(1);
  }
  fs.mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  await page.goto("about:blank");

  // Keyed by slug so the preview delivery replaces a round asset in place:
  // a Map keeps the first insertion's position, so the generated map stays in
  // the readable order SET declares and only the artwork changes.
  const built = new Map();
  const missing = [];
  const droppedGifs = [];

  const jobs = [
    ...SET.map(([slug, r, stem, kind, label]) => ({
      slug, kind, label,
      png: path.join(PKG, round(r), stem + ".png"),
      gifPath: path.join(PKG, round(r), stem + ".gif"),
      id: `${stem}.png`,
    })),
    ...PREVIEW.map(([slug, kind, label]) => ({
      slug, kind, label,
      png: path.join(PREVIEW_DIR, slug + ".png"),
      gifPath: null,
      id: `raw/${slug}.png`,
    })),
  ];

  for (const { slug, kind, label, png, gifPath, id } of jobs) {
    if (!fs.existsSync(png)) { missing.push(`${slug} (${id})`); continue; }

    const buf = fs.readFileSync(png);
    const uri = "data:image/png;base64," + buf.toString("base64");

    const art = await page.evaluate(async ({ u, target, q }) => {
      const img = new Image(); img.src = u; await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0);

      // Some delivered PNGs carry a faint wash over the whole canvas instead of
      // a clean cut-out (31-zeke-mascot-hero has 100k pixels at alpha 32-63).
      // Left alone it survives as a grey box on dark surfaces, and it defeats
      // the trim below, which would then find no margin at all. Real artwork
      // sits at alpha 224+ with a thin antialiasing ramp, so anything under the
      // floor is wash: drop it before measuring or resizing.
      const ALPHA_FLOOR = 64;
      const im = g.getImageData(0, 0, c.width, c.height);
      const d = im.data;
      let washed = 0;
      for (let i = 3; i < d.length; i += 4) {
        if (d[i] > 0 && d[i] < ALPHA_FLOOR) { d[i] = 0; washed++; }
      }
      if (washed) g.putImageData(im, 0, 0);

      // Trim the transparent margin so every asset is framed the same way.
      let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0, opaque = 0;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        if (d[(y * c.width + x) * 4 + 3] > 8) {
          opaque++;
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
      const transparent = opaque < c.width * c.height * 0.985;
      if (!transparent) { x0 = 0; y0 = 0; x1 = c.width - 1; y1 = c.height - 1; }
      const w = x1 - x0 + 1, h = y1 - y0 + 1;

      const scale = Math.min(1, target / Math.max(w, h));
      const t = document.createElement("canvas");
      t.width = Math.round(w * scale); t.height = Math.round(h * scale);
      const tg = t.getContext("2d");
      tg.imageSmoothingQuality = "high";
      tg.drawImage(c, x0, y0, w, h, 0, 0, t.width, t.height);
      return { data: t.toDataURL("image/webp", q).split(",")[1], w: t.width, h: t.height, transparent, srcW: img.width, washed };
    }, { u: uri, target: TARGET[kind], q: QUALITY[kind] });

    const webp = Buffer.from(art.data, "base64");
    fs.writeFileSync(path.join(OUT, slug + ".webp"), webp);

    // Ship the animated source only when it is light enough to fetch on
    // demand. The preview delivery is stills only, so it carries no gifPath;
    // a slug it replaces loses the round asset's GIF with it, which is what
    // we want — a new still must not keep the old animation.
    let gif = null;
    if (gifPath && fs.existsSync(gifPath)) {
      const g = fs.readFileSync(gifPath);
      if (kb(g.length) <= GIF_MAX_KB) {
        fs.writeFileSync(path.join(OUT, slug + ".gif"), g);
        gif = kb(g.length);
      } else {
        droppedGifs.push(`${slug} ${kb(g.length)} KB`);
      }
    }

    // A replacement with no GIF must not leave the old one behind: the map
    // would stop pointing at it, but the file would still ship.
    const orphan = path.join(OUT, slug + ".gif");
    if (!gif && fs.existsSync(orphan)) fs.unlinkSync(orphan);

    built.set(slug, { slug, label, kind, ...art, kb: kb(webp.length), inKb: kb(buf.length), gif });
    console.log(
      `${slug.padEnd(20)} ${kind.padEnd(7)} ${String(art.srcW).padStart(4)}px -> ${art.w}x${art.h}`
      + `  ${String(kb(buf.length)).padStart(4)} KB -> ${String(kb(webp.length)).padStart(3)} KB`
      + (gif ? `  + gif ${gif} KB` : "")
      + (art.transparent ? "" : "   ** no transparency **"));
  }
  await browser.close();

  const marks = [];
  for (const [slug, r, stem, label] of MARKS) {
    const svg = path.join(PKG, round(r), stem + ".svg");
    if (!fs.existsSync(svg)) { missing.push(`${slug} (${stem}.svg)`); continue; }
    const s = fs.readFileSync(svg, "utf8");
    fs.writeFileSync(path.join(OUT, slug + ".svg"), s);
    const vb = /viewBox="([\d.\s-]+)"/.exec(s);
    const [, , w, h] = vb ? vb[1].trim().split(/\s+/).map(Number) : [0, 0, 512, 512];
    marks.push({ slug, label, w, h, kb: kb(Buffer.byteLength(s)) });
    console.log(`${slug.padEnd(20)} svg     ${w}x${h}  ${kb(Buffer.byteLength(s))} KB`);
  }

  /* ----------------------------- the TS map ------------------------------ */
  // One entry per slug, in SET's order, with the preview renders swapped in.
  const assets = [...built.values()];
  const entry = (ext) => (a) =>
    `  "${a.slug}": { src: "/splashz/blueprint/${a.slug}.${ext}", w: ${a.w}, h: ${a.h}, label: ${JSON.stringify(a.label)}`
    + (a.gif ? `, gif: "/splashz/blueprint/${a.slug}.gif"` : "")
    + ` },`;

  const ts = `// Generated by design/blueprint/build-assets.cjs — do not edit by hand.
//
// The Splashz Blueprint illustration set: stable slug -> served path and the
// intrinsic size it was encoded at, so every <img> can reserve its space and
// nothing shifts on load. \`gif\` is present only where an animated source is
// light enough to fetch on demand; everything else is a still.
//
// Rebuild: BLUEPRINT_PKG=<extracted package> node design/blueprint/build-assets.cjs

export interface BlueprintArt {
  readonly src: string;
  readonly w: number;
  readonly h: number;
  readonly label: string;
  readonly gif?: string;
}

export const BLUEPRINT_ART = {
${assets.map(entry("webp")).join("\n")}
} as const satisfies Record<string, BlueprintArt>;

export type ArtName = keyof typeof BLUEPRINT_ART;

/** The approved marks, as SVG. DESIGN.md section 1: angular Z, no dots. */
export const BLUEPRINT_MARKS = {
${marks.map(entry("svg")).join("\n")}
} as const satisfies Record<string, BlueprintArt>;

export type MarkName = keyof typeof BLUEPRINT_MARKS;

export const art = (name: ArtName): BlueprintArt => BLUEPRINT_ART[name];
`;

  fs.writeFileSync(MAP, ts);

  /* ------------------------------- report -------------------------------- */
  const total = assets.reduce((a, x) => a + x.kb, 0);
  const gifTotal = assets.reduce((a, x) => a + (x.gif || 0), 0);
  console.log(`\n${assets.length} stills, ${total} KB (${Math.round(total / assets.length)} KB average).`);
  console.log(`${assets.filter((b) => b.gif).length} animated, ${gifTotal} KB, fetched only on demand.`);
  console.log(`${marks.length} marks as SVG.`);
  console.log(`${MAP} written.`);
  if (droppedGifs.length) {
    console.log(`\nStill only — the GIF is over ${GIF_MAX_KB} KB: ${droppedGifs.join(", ")}`);
  }
  if (missing.length) {
    console.log(`\nNot in the package: ${missing.join(", ")}`);
  }
  const opaque = assets.filter((b) => !b.transparent).map((b) => b.slug);
  if (opaque.length) console.log(`\nNo transparency (sits on its own background): ${opaque.join(", ")}`);
  const washedOut = assets.filter((b) => b.washed > b.srcW * b.srcW * 0.02);
  if (washedOut.length) {
    console.log(`\nA faint wash was cleared off the cut-out: ${washedOut.map((b) => `${b.slug} ${Math.round((b.washed / (b.srcW * b.srcW)) * 100)}%`).join(", ")}`);
  }
})();
