# Splashz mark: prompts for GPT Image

The teal "S" swirl in `public/brand/splashz-mark-*.png` is retired from the landing page. The page now
uses an interim vector mark, `design/preview/art/splashz-mark.svg`: a slanted Z with three droplets
flying off its top-right corner. The prompts below are for the final mark, which replaces both.

## What the mark has to do

- Read at 24 px (the nav circle, the browser tab) and at 512 px (the app icon) without changing.
- Work in one colour: white on the card gradients and the blue footer, ink on white.
- Sit next to the Anton wordmark, which is set upright with a 12° slant on the second word.
- Carry one idea, a splash, and nothing else. No coins, no phones, no QR codes, no S.
- Two colours at most: ink `#0B0F17` and Splashz blue `#2463EB`. Lime `#C6F36A` only as a single accent.

Ask for 1024×1024, PNG, on a plain white background. Generate four to eight, pick one, then send me
the PNG. I trace it to SVG, cut the WebP and PNG sizes, and swap it into the preview, the nav, the
card, the footer and the app icon.

## Prompt A: the Z splash (the direction the page is built around)

> Flat vector logo mark for a payments app, a single bold geometric capital letter Z, heavy slab
> strokes, the whole letter slanted 12 degrees to the right like italic display type, solid ink
> black (#0B0F17). From the top-right corner of the Z, three round water droplets of decreasing size
> fly up and to the right in a short arc, solid royal blue (#2463EB), no outlines. Only the letter
> and the droplets. Plain pure white background, centred, generous empty margin on all sides, no
> text, no other letters, no words, no gradients, no shadows, no 3D, no texture, no background
> shapes, no frame. Clean edges, even stroke weight, the kind of mark that still reads at 16 pixels.

Variants to try in the same run:
- "…the Z's diagonal stroke tapers slightly like a brush of water…" (a little more organic).
- "…the droplets are lime green (#C6F36A)…" (lime accent instead of blue).
- "…the three droplets are replaced by one large drop and two tiny dots…" (quieter).

## Prompt B: the ripple Z (a second direction, in case A feels too plain)

> Flat vector logo mark, a bold geometric capital Z in solid ink black (#0B0F17), slanted 12
> degrees to the right, centred inside three thin concentric circles in royal blue (#2463EB) that
> suggest ripples spreading on water. The rings are open at the top right where a single round
> droplet in blue sits just outside the outer ring. Only these shapes. Plain pure white background,
> generous margin, no text, no other letters, no gradients, no shadows, no 3D, no texture, no frame.
> Minimal, geometric, even line weights.

## Prompt C: the app icon tile (run after A or B is chosen)

> App icon, a rounded square filled with solid royal blue (#2463EB), centred on it the same
> logo mark as before drawn in solid white: a bold geometric capital Z slanted 12 degrees to the
> right with three round droplets flying off its top-right corner. Flat vector, no gradient, no
> shadow, no border, no text. The mark fills about 60 percent of the tile. Plain white background
> around the tile, 1024 by 1024.

## Prompt D: the mark with the wordmark (for a social preview or the README)

> Horizontal lockup on a plain white background: on the left the Splashz logo mark, a bold
> geometric capital Z in solid ink black slanted 12 degrees to the right with three round royal
> blue droplets flying off its top-right corner; on the right the word SPLASHZ in a very heavy,
> tall, condensed sans-serif in solid ink black, all capitals, tight letter spacing, the final Z
> in royal blue. Flat vector, no gradients, no shadows, no 3D, no texture, no tagline, no other text.

## What to check before you pick one

- Cover the droplets with your thumb. The Z alone must still look like a Z, not a lightning bolt or a 7.
- Shrink the image to a thumbnail. If the droplets vanish, they are too small or too many.
- The slant should match the page's italic (12°). If it leans more, the Z starts to look like an N.
- No part of the mark should touch the edge of the canvas. If it does, I lose the margin when cutting.
- Reject anything with a gradient, a glow, a bevel, or a fourth colour. It will not survive one-colour use.

## Where the mark goes once chosen

| Place | File | Size |
|---|---|---|
| Landing page nav, card, footer, marquee dots | `design/preview/art/splashz-mark.svg` (traced) | vector |
| App icon, splash screen, PWA manifest | `public/brand/splashz-mark-{128,256,512}.png` | 128, 256, 512 |
| In-app mark component | `src/components/glass/splashz-mark.tsx` | vector |
