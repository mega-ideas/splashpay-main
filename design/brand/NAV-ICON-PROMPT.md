# Navigation icons: generation prompt (13 Dec 2026)

Eight icons, one set. Paste **Block A** once, then **one** of the eight blocks
below it, per image. Generate them one at a time — asking for a sheet of eight
gives you eight slightly different styles.

Target: 512×512 PNG, transparent background. The app draws them at 24–28 px, so
every shape has to survive being 5% of the size you are looking at.

---

## Block A — the style, paste this above every icon prompt

```
A single app navigation icon, centred, on a fully transparent background.

Style: glassmorphism. The icon is built from two or three overlapping panes of
frosted glass, 3–4 px thick, with visible edge thickness and a soft refracted
glow where panes cross. Each pane is translucent — about 55% opacity — with a
faint 1 px bright rim along its top-left edge and a cool shadow under its
bottom-right. Light falls from the upper left at roughly 35°. One soft
specular highlight per pane, no lens flare.

Palette: cool electric blue (#2F6BFF) through violet (#6E4BFF), with a single
warm accent of soft amber (#FFC24A) used on no more than 15% of the icon. Glass
tints are blue-violet; the amber appears only as the one element the eye should
land on first. No other hues. No gradients outside this range.

Geometry: thick rounded strokes, 10–12% of the canvas width, with generously
rounded ends and corners. Simple, closed, confident shapes — the kind that read
at 24 px. No thin lines, no hairlines, no fine detail, no inner texture.

Framing: the icon fills about 76% of the canvas with even margin on all sides.
Front-facing, flat-on, no perspective and no isometric tilt. No drop shadow on
the canvas, no background plate, no circle or squircle behind it, no card, no
container.

Absolutely no text, no letters, no numbers, no watermark, no brand logo, no
currency symbol of any real currency, no company mark. No photorealism, no 3D
render of a physical object, no skeuomorphic leather or metal.

Output: 512×512, PNG with true alpha transparency.
```

---

## The eight icons

Numbered as the nav uses them, mobile first. Four are the Pay pill (1–4), one
is the round button that takes you to Trade (5), two are the Trade pill (6–7),
and one is the round button that brings you back to Pay (8). Names in brackets
are the labels, for your reference — **do not draw the words.**

Collect has no icon here: it is behind a flag and off by default, so it is not
on the bar you are looking at.

### 1 — Home [Home, Pay mode]
```
Subject: a house. A simple pitched roof over a square body, drawn as two
overlapping glass panes — the roof one pane, the body another, the roof
slightly in front. The doorway is a small amber rounded rectangle, the only
warm element.
```

### 2 — Scan [Scan, the lit centre button]
```
Subject: a QR viewfinder. Four thick corner brackets forming a square frame,
each bracket its own glass pane. A single amber horizontal scan line crosses
the middle of the frame, glowing softly where it passes behind the glass.
The centre of the frame is empty.
```

### 3 — Earn [Earn]
```
Subject: a sprouting plant. A thick stem rising from a rounded base, with two
broad leaves — one left and lower, one right and higher — each leaf a separate
glass pane overlapping the stem. A single small amber dot sits at the growing
tip. No pot, no soil, no roots.
```

### 4 — Card [Card]
```
Subject: a payment card. A rounded rectangle in landscape, tilted about 8° so
the top-right corner lifts, with a second card pane offset behind it by a
quarter of its width. A small amber rounded square sits where a chip would be,
in the upper left of the front card. No stripes, no numbers, no logo.
```

### 5 — Trade [the round mode button, while you are in Pay mode]
```
Subject: two candlesticks inside a rounded square frame. The frame is a thick
glass outline; inside it, two short vertical rounded bars with wicks, the right
one taller and amber, the left shorter and blue-violet glass. The frame reads
as a button face, the candles as its content.
```

### 6 — Perpetual [the Trade hub]
```
Subject: a rising candlestick pair. Two vertical rounded bars of different
heights side by side, each with a thin wick above and below, built as glass
panes. The taller right-hand bar is amber; the left one is blue-violet glass.
No axis, no grid, no background chart.
```

### 7 — Markets [Markets]
```
Subject: a rising line over bars. Three vertical rounded bars of increasing
height, left to right, in blue-violet glass, with a single thick amber line
rising diagonally across them and ending in a small rounded arrowhead at the
top right. No axis, no labels.
```

### 8 — Pay [the round mode button, while you are in Trade mode]
```
Subject: a wallet inside a rounded square frame. The frame is a thick glass
outline; inside it, a simple wallet shape — a rounded rectangle with a flap
across its upper third and one small amber circle on the flap's right edge,
where a clasp would sit. The frame reads as a button face, the wallet as its
content.
```

---

## Landed, 14 December 2026

All eight were drawn and are in `public/nav/`, normalised at build time: each
one trimmed to its alpha bounds and re-padded so a house and a pair of candles
end up the same optical size, 128x128 PNG with real transparency. All eight
are in the nav.

| File | Where |
|---|---|
| `nav-home.png` | Pay tab |
| `nav-earn.png` | Pay tab |
| `nav-card.png` | Pay tab |
| `nav-scan.png` | the hero chip |
| `nav-perps.png` | Trade tab, with PERPS_ENABLED |
| `nav-markets.png` | Trade tab |
| `nav-trade.png` | the round mode button, seen from Pay |
| `nav-pay.png` | the round mode button, seen from Trade |

The two mode buttons were drawn as button faces, with their own frame, so
they **replace** the solid `mode-btn-tile` rather than sitting inside it. Put
on the tile they read as a blue square with a speck of amber: a glass icon on
a solid accent field has nothing to be translucent against.

Scan took the same lesson a step further. It is the hero - a 36px chip, the
one raised thing in the bar - and on a solid `--accent` fill the drawn QR's
brackets vanished into the blue, leaving only the amber bar. Five fills were
compared on the real nav surface in both schemes
(`design/round2/scan-hero-options.png`): solid accent with the old white
glyph; solid accent with the art; `--accent-soft` with the art; `--surface`
with the art; and the bare art with no chip.

`--accent-soft` won. It gives the glass something to read against and keeps
Scan in the accent family in both schemes - pale blue in light, deep navy in
dark - without inventing a colour. The active ring goes solid `--accent`,
because a soft ring on a soft chip is no ring at all.

The honest cost: Scan is no longer the one block of solid accent in the bar.
Its prominence now comes from the chip and from the icon's own colour rather
than from a field of blue, so the hero is quieter than it was.

Collect has no drawn icon and keeps Phosphor; it is behind a flag and off.

Because a drawn icon carries its own colour, an active tab is now marked by
the indicator pill and the accent label alone, not by a heavier glyph. That is
what `aria-current` says anyway, and what the pill already did.

---

## After you have the eight files

Name them `nav-home.png`, `nav-scan.png`, `nav-earn.png`, `nav-card.png`,
`nav-trade.png`, `nav-perps.png`, `nav-markets.png`, `nav-pay.png`, and drop
them in `public/nav/`. (Done - see above.)

Two things to check before you accept a generation:
- squint at it, or shrink the preview to about 5% — if the shape dissolves, the
  strokes are too thin; regenerate with "thicker strokes" added;
- open it on a white page and a near-black one. Glass at 55% opacity can vanish
  on one of them. If it does, say "raise the glass opacity to 70%".
