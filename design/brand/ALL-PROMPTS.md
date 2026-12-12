# Splashz — every prompt, in one place

11 Dec 2026. Three prompts. Paste each into ChatGPT on its own, in its own chat.

1. **The logo** — refine the mark, get the colour system, the isometric version and the lockup.
2. **The icon set** — more icons in the flat isometric style already built.
3. **The illustrations** — the 3D sculptural hero tier, only if you still want it.

**Before anything: attach `public/brand/marks/ink-blue-512.png`** to the logo chat. It matters more than any wording. Without it the model draws a generic italic Z.

**The recolours are already done.** Nine colourways plus the app tile are at `public/brand/marks/`, generated from the SVG by swapping two fills, so they cannot drift. Part 2 of the logo prompt is there so the model sees the whole system while it draws, not because you need it to make the files.

---

# PROMPT 1 — THE LOGO

> I am refining the logo for Splashz, a non-custodial mobile payments app. The attached PNG is the current mark. Work from it — I want this mark refined, not a new one.
>
> **THE MARK, DESCRIBED.** A bold capital letter Z, slanted about 12° to the right, built from three parts on a square canvas:
>
> 1. **The top bar** — a flat parallelogram with horizontal top and bottom edges, sheared to the right. It starts at the left edge and runs about three quarters of the way across. Its top edge sits about 27% down the canvas, its bottom edge about 43% down. Its right end narrows to a point.
>
> 2. **The diagonal** — and this is the part that makes the mark. It is **not** a straight slab. It is a sweeping curve, concave along its upper-left side, starting as a fine point at the top bar's right tip and widening steadily as it sweeps down and to the left into the bottom bar. It should read like a brush stroke, or a wave of water pulling back — motion, not geometry. A thin wedge of empty space separates the top bar's underside from the diagonal's upper edge. That sliver is the counter that makes the shape read as a Z rather than a solid triangle. Keep it open.
>
> 3. **The bottom bar** — a flat parallelogram, horizontal top and bottom edges, sheared right, running from the left edge to about three quarters across. Top edge about 77% down, bottom edge about 92% down.
>
> 4. **The droplets** — three solid circles flying up and to the right from the top bar's pointed tip, along a shallow rising arc, each smaller than the last. Roughly: a large one at 79% across and 21% down with a radius about 5% of the canvas; a medium one at 88% across, 14% down, radius about 3%; a small one at 96% across, 10% down, radius about 2%. They are separate from the Z and from each other, never touching.
>
> **COLOUR.** The letter is near-black ink `#0B0F17`. The droplets are royal blue `#2463EB`. Two colours only.
>
> **WHAT I NEED — four parts, in this order.**
>
> **Part 1 — the master mark.** One refined version of the mark above on a plain white background, 1024×1024, centred, with generous empty margin on every side. Flat vector, crisp edges, even optical weight. Smooth the diagonal's curve and balance the three parts, but keep the proportions and the slant. Do not restyle it.
>
> **Part 2 — the colour system,** as a labelled reference sheet. The same mark in each of:
> - ink `#0B0F17` letter, blue `#2463EB` droplets, on white — the primary
> - all white, on royal blue `#2463EB` — for the card and the footer
> - white letter, blue `#2463EB` droplets, on near-black `#0E1013`
> - white letter, lime `#C6F36A` droplets, on dark green `#0C2F27`
> - white letter, amber `#FFB36B` droplets, on deep red `#C2304F`
> - white letter, periwinkle `#8B8BFF` droplets, on charcoal `#17181F`
> - all ink on white, and all white on near-black — the one-colour versions
> - an app icon: a rounded square of royal blue `#2463EB` with the all-white mark centred, filling about 60% of the tile
>
> **Part 3 — an isometric version,** to sit alongside an existing icon set. Draw the same Z as a solid object in true 30° isometric projection, seen three-quarters from above: extruded about a fifth of its height, with a flat bone-white top face, a royal-blue left face and a darker blue right face, and a single uniform black outline about 2.5px at 120px. The three droplets become small isometric spheres floating off the tip, same blue. Flat fills only — no gradient, no gloss, no cast shadow. Transparent background.
>
> **Part 4 — the horizontal lockup.** The mark on the left, and to its right the word **splashz** in a heavy geometric sans, all lowercase, tight letter-spacing, in the same ink. The mark's height should match the lowercase x-height plus ascender. Plain white background, generous margin.
>
> **NEVER.** No gradients, no glows, no bevels, no drop shadows, no 3D in Parts 1, 2 and 4. No outlines around the flat versions. No fourth colour. No letter other than the Z — no S, no P, no full word inside the mark. No coins, phones, QR codes, wallets or waves as extra objects. No tagline, no frame, no background pattern. Nothing touching the canvas edge.
>
> **CHECKS before you show me anything.** Cover the droplets with your thumb: the Z alone must still read as a Z, not a 7 and not a lightning bolt. Shrink it to 20 pixels: the largest droplet must still be visible. The counter between the top bar and the diagonal must stay open at every size. The slant must be about 12° — more and it starts to look like an N.
>
> Give me four to eight options for Part 1 first. I will pick one, and only then do Parts 2, 3 and 4 from the one I pick.

---

# PROMPT 2 — THE ICON SET

Twelve icons already exist as SVG at `/splashz-kit.html`, generated by `design/icons-r2/build-kit.cjs`. Use this prompt to add more in the same style, or to get polished raster versions.

**Attach a screenshot of the existing set.** Same rule as the logo: the reference does more than the wording.

> I have an isometric icon set for a payments app and I need more icons in exactly the same style. The attached image is the existing set — match it precisely.
>
> **CONSTRUCTION.** True isometric projection on 30° axes, seen three-quarters from above. Every icon uses the identical camera — no icon is rotated, tilted or scaled differently from the others. Each solid shows exactly three faces: a flat **bone-white top** `#F2EFE6`, a **left face in the icon's hue**, and a **right face in a darkened version of that same hue**, about 35% darker. There is no light source and no shading beyond those three flat tones — which face you see is the only thing that sets its value. No gradients anywhere.
>
> **OUTLINE.** One uniform black outline `#111317` around every solid and every face edge, about 2.5px at a 120px canvas, with rounded joins. The weight never varies — not for emphasis, not for depth, not between icons.
>
> **RIBBONS.** Where money or motion moves between objects, draw a thick rounded ribbon: a wide black stroke with a narrower coloured stroke laid over it, so the ribbon carries the same black outline as everything else. Ribbons arc; they never run straight between two points.
>
> **PALETTE.** Bone `#F2EFE6` for every top face. Hues, one per icon: cobalt `#2463EB`, chartreuse `#C8FF32`, jade `#15B37E`, marigold `#FFB01F`, coral `#FF5A4E`, violet `#7B3FE4`. One hue per icon plus bone — never two hues on the same solid.
>
> **SUBJECTS.** Each icon is one simple object or a small group, built from boxes, cylinders and ribbons. Keep the silhouette unambiguous at 44px: if an icon reads as a different object at a glance, redraw it as a different object rather than adding detail.
>
> [List the icons you want here, one line each.]
>
> **NEVER.** No gradients, no gloss, no glow, no cast shadows, no ambient occlusion, no texture, no outlines in any colour but black. No faces, no characters, no hands. No logos, no letters, no numbers, no brand marks of any kind on any surface. No background — transparent, with the icon centred and a generous margin.
>
> **OUTPUT.** One icon per image, square, transparent background, 1024×1024. Never a combined sheet.

**The subject list the existing twelve use**, if you want to extend rather than replace:

| Icon | Hue | The object |
|---|---|---|
| Scan | cobalt | A table tent on a base, QR blocks on its face, a chartreuse scan band across it |
| Pay | marigold | Two plinths of different heights, a ribbon arcing from the taller to a coin on the shorter |
| Add money | jade | A stack of three coins, a fourth arriving on a ribbon from the upper right |
| Receive | jade | An open tray with a recess, a coin in it, a chevron above |
| Send | cobalt | A launch pad, a ribbon arcing up to an airborne paper plane |
| Cash out | coral | A dispenser box, a dark mouth on its front face, two coins stacked at the mouth |
| Earn | chartreuse | Three ascending steps, tallest at the back, a ribbon carrying a coin to the top |
| Swap | violet | Two cylinders, one violet one marigold, a ribbon over the top and another behind |
| Split | violet | A bill torn into three strips, fanned, a coin on each |
| Card | cobalt | A flat slab, a chip panel and a magnetic band on its top face |
| Orders | bone | A paper slab with four rows of text and a jade tick disc |
| Market | marigold | Three bars of rising height, a ribbon arcing up across them |

---

# PROMPT 3 — THE ILLUSTRATIONS (optional)

The 3D sculptural hero tier from `design/icons-r2/BRIEF.md`. Separate from the icon set — these are large, rare and raster: Home hero, empty states, the success screen, the landing page. **One icon per request, never a sheet.** Keep the style block identical every time and change only the first line and the two hues.

> A single abstract 3D sculpture representing `<ACTION>`, floating.
>
> **FORM.** Sculptural and architectural — not an object and not a character. No faces. No literal props: no coins, cards, wallets, receipts, cups, bags, safes or rockets. It should read as a piece of modern sculpture that happens to describe a financial action.
>
> **MATERIALS.** Exactly two, in contrast.
> 1. The structure: a solid form in deep glossy resin, `<STRUCTURE HUE>`, saturated and heavy, with a crisp specular highlight running along its curves. Not matte, not clay, not metal, not chrome.
> 2. The money: translucent liquid in `<LIQUID HUE>` with real volume, lit from within so it glows where thickest and throws coloured light onto the structure where they touch. Viscous and heavy, with two or three separated droplets trailing it. Never thin, watery or a spray.
>
> **CAMERA.** Three-quarter view from slightly above, the form turned a few degrees to the left. Identical on every icon. No dramatic angle, no dutch tilt, no close crop.
>
> **LIGHT.** A soft key from the upper left, a cooler fill from the lower right, a faint rim along the top edge. High-end studio product photography. Not cinematic, not moody, not neon.
>
> **PALETTE.** Only the two hues above. No white structure, no grey, no third colour, and no blue near `#2455FF`.
>
> **FINISH.** Premium and physical, with the weight of a real object. NOT a cartoon, NOT a sticker, NOT a game asset, NOT inflatable, NOT clay. No gradient background, no iridescence, no chrome, no holographic sheen, no neon rim light, no particles, no sparkles, no lens flare.
>
> **NO BRANDING.** No logo, no emblem, no monogram, no letter mark, no Z, no splash or droplet-cluster motif, no swoosh, on any surface. No text, no letters, no numbers.
>
> **OUTPUT.** Transparent background, square, centred, generous margin, nothing cropped. A single asset, not a sheet.

Substitute per icon:

| `<ACTION>` | Structure | Liquid |
|---|---|---|
| a standing arch with a flat blade of liquid passing through the opening | cobalt `#1B3FE0` | chartreuse `#C8FF32` |
| two offset rings with one arc of liquid crossing between them | molten orange `#FF7A1A` | cobalt `#1B3FE0` |
| two interlocked rings with liquid circulating through both | violet `#7B3FE4` | chartreuse `#C8FF32` |
| a deep open vessel filled most of the way, one drop about to land | chartreuse `#C8FF32` | magenta `#FF4569` |
| a curved ramp launching a droplet, the droplet airborne with a trailing ribbon | molten orange `#FF7A1A` | cobalt `#1B3FE0` |
| a wide funnel with liquid pouring in and pooling in the bowl below | cobalt `#1B3FE0` | chartreuse `#C8FF32` |
| a wedge dividing one incoming stream into three | violet `#7B3FE4` | chartreuse `#C8FF32` |
| a plinth with a round aperture, liquid draining down through it | chartreuse `#C8FF32` | magenta `#FF4569` |

### The consistency protocol — this decides quality more than the wording

1. **Get the first one perfect.** Everything else is judged against it.
2. **Stay in one chat.** Never a fresh chat per icon.
3. **For every one after the first, attach the first** and say: *"Same style, same camera, same two materials, same lighting. New subject: `<ACTION>`."*
4. **Never ask for a sheet.**
5. **Reject and regenerate on any of**: a visible logo or Z, a cartoon face, chrome, iridescence, a gradient background, a baked-in drop shadow, or a camera angle that does not match the first.
6. **Keep the raw 1024px PNGs.** Downscaling is reversible; regenerating is not.

---

## What to send back

| You got | Send me | I do |
|---|---|---|
| The logo, Part 1 | the 1024px PNG | trace to SVG, rerun `build-colourways.cjs`, all 27 files regenerate |
| New icons | the PNGs | add them to `build-kit.cjs` as SVG, or drop them in `assets/raw/` for `build-assets.cjs` |
| Illustrations | the PNGs | `build-assets.cjs` trims, converts to WebP at 512px and rebuilds the preview |
