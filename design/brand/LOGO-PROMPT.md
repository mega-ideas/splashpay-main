# The Splashz logo — one prompt for ChatGPT

Written 11 Dec 2026. Supersedes the four split prompts in `logo-prompts.md`, whose opening paragraph is also wrong: it calls the current mark a "teal S swirl". It is not. The real mark is a slanted Z with three droplets, and it is the asset at `public/brand/splashz-mark-512.png`.

---

## Read this before you paste anything

**The recolours are already done, exactly, and did not need a model.** The mark is two paths and three circles — 496 bytes. Changing its colour is a fill swap, so nine colourways plus the app tile are generated at `public/brand/marks/` (SVG, and PNG at 128/256/512), including the **white** one you asked for. See them at `/marks.html`. An image model redrawing the mark nine times would give you nine slightly different marks; a fill swap gives you one mark nine times. Use the generated files for anything that is only a colour change.

**What a model is actually for** is Parts 1, 3 and 4 below — a refined redraw of the letterform, an isometric version for the icon set, and the lockup. Part 2 is in the prompt only so the model has the full colour system in view while it draws.

**Attach `public/brand/marks/ink-blue-512.png` to the chat.** This matters more than any wording below. Without the reference it will draw a generic italic Z; with it, it has the real curve to work from.

---

## The prompt

Paste everything between the rules, with the reference image attached.

---

I am refining the logo for Splashz, a non-custodial mobile payments app. The attached PNG is the current mark. Work from it — I want this mark refined, not a new one.

**THE MARK, DESCRIBED.** A bold capital letter Z, slanted about 12° to the right, built from three parts on a square canvas:

1. **The top bar** — a flat parallelogram with horizontal top and bottom edges, sheared to the right. It starts at the left edge and runs about three quarters of the way across. Its top edge sits about 27% down the canvas, its bottom edge about 43% down. Its right end narrows to a point.

2. **The diagonal** — and this is the part that makes the mark. It is **not** a straight slab. It is a sweeping curve, concave along its upper-left side, starting as a fine point at the top bar's right tip and widening steadily as it sweeps down and to the left into the bottom bar. It should read like a brush stroke, or a wave of water pulling back — motion, not geometry. A thin wedge of empty space separates the top bar's underside from the diagonal's upper edge. That sliver is the counter that makes the shape read as a Z rather than a solid triangle. Keep it open.

3. **The bottom bar** — a flat parallelogram, horizontal top and bottom edges, sheared right, running from the left edge to about three quarters across. Top edge about 77% down, bottom edge about 92% down.

4. **The droplets** — three solid circles flying up and to the right from the top bar's pointed tip, along a shallow rising arc, each smaller than the last. Roughly: a large one at 79% across and 21% down with a radius about 5% of the canvas; a medium one at 88% across, 14% down, radius about 3%; a small one at 96% across, 10% down, radius about 2%. They are separate from the Z and from each other, never touching.

**COLOUR.** The letter is near-black ink `#0B0F17`. The droplets are royal blue `#2463EB`. Two colours only.

**WHAT I NEED — four parts, in this order.**

**Part 1 — the master mark.** One refined version of the mark above on a plain white background, 1024×1024, centred, with generous empty margin on every side. Flat vector, crisp edges, even optical weight. Smooth the diagonal's curve and balance the three parts, but keep the proportions and the slant. Do not restyle it.

**Part 2 — the colour system,** as a labelled reference sheet. The same mark in each of:
- ink `#0B0F17` letter, blue `#2463EB` droplets, on white — the primary
- all white, on royal blue `#2463EB` — for the card and the footer
- white letter, blue `#2463EB` droplets, on near-black `#0E1013`
- white letter, lime `#C6F36A` droplets, on dark green `#0C2F27`
- white letter, amber `#FFB36B` droplets, on deep red `#C2304F`
- white letter, periwinkle `#8B8BFF` droplets, on charcoal `#17181F`
- all ink on white, and all white on near-black — the one-colour versions
- an app icon: a rounded square of royal blue `#2463EB` with the all-white mark centred, filling about 60% of the tile

**Part 3 — an isometric version,** to sit alongside an existing icon set. Draw the same Z as a solid object in true 30° isometric projection, seen three-quarters from above: extruded about a fifth of its height, with a flat bone-white top face, a royal-blue left face and a darker blue right face, and a single uniform black outline about 2.5px at 120px. The three droplets become small isometric spheres floating off the tip, same blue. Flat fills only — no gradient, no gloss, no cast shadow. Transparent background.

**Part 4 — the horizontal lockup.** The mark on the left, and to its right the word **splashz** in a heavy geometric sans, all lowercase, tight letter-spacing, in the same ink. The mark's height should match the lowercase x-height plus ascender. Plain white background, generous margin.

**NEVER.** No gradients, no glows, no bevels, no drop shadows, no 3D in Parts 1, 2 and 4. No outlines around the flat versions. No fourth colour. No letter other than the Z — no S, no P, no full word inside the mark. No coins, phones, QR codes, wallets or waves as extra objects. No tagline, no frame, no background pattern. Nothing touching the canvas edge.

**CHECKS before you show me anything.** Cover the droplets with your thumb: the Z alone must still read as a Z, not a 7 and not a lightning bolt. Shrink it to 20 pixels: the largest droplet must still be visible. The counter between the top bar and the diagonal must stay open at every size. The slant must be about 12° — more and it starts to look like an N.

Give me four to eight options for Part 1 first. I will pick one, and only then do Parts 2, 3 and 4 from the one I pick.

---

## After you have the files back

Send me the Part 1 PNG. I trace it to SVG, regenerate all nine colourways and the 27 PNGs from the new geometry with `node design/brand/build-colourways.cjs`, and swap it into the nav, the card, the footer, the app icon and the preview pages. Nothing downstream has to be redrawn by hand.

Keep the raw 1024px PNGs. Tracing from a downscaled copy loses the curve.

## Where the mark is used today

| Place | File |
|---|---|
| Landing page nav, footer, card | `design/preview/art/splashz-mark.svg` |
| App icon, splash screen, PWA manifest | `public/brand/splashz-mark-{128,256,512}.png` |
| In-app mark component | `src/components/onboarding/splashz-mark.tsx` |
| Every colourway, generated | `public/brand/marks/` |
| The card art | `src/components/card/card-art.tsx` — still draws a text wordmark, not the mark |
