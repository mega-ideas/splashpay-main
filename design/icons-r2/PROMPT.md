# Splashz icon system — "Kopitiam Electric"

Two prompts. They are not interchangeable.

- **Prompt A** is the production brief. Give it to an illustrator, or to After Effects + Bodymovin. It asks for real deliverables (SVG, Lottie) and states technical constraints.
- **Prompt B** is the image-model version, for GPT Image / Midjourney / Firefly. It asks only for a picture. Everything an image model cannot act on has been stripped out.

**You probably need neither.** All eight icons already exist as working animated SVG in `public/icons-preview.html`. An image model returns a PNG, which would have to be re-traced to vector and cannot animate. Use Prompt B only to explore a *different* look before committing.

---

## Prompt A — production brief

> Copy everything between the rules. Written for a person or for After Effects.

---

### SPLASHZ ICON SYSTEM — "Kopitiam Electric"

**SUBJECT.** A set of 8 icons for a Malaysian café payments wallet. Every icon is a real object from a kopitiam table, never an abstract fintech symbol. The eight: table QR tent, kopi cup on a saucer, stack of three coins, payment card, till receipt, paper plane folded from a receipt, billfold wallet with cards in it, metal table-number clip.

**STYLE.** Flat 2D vector. Screen-printed, like a café menu or a risograph poster. Absolutely no 3D render, no gradient, no blur, no bevel, no glow, no texture, no photographic shading.

**CONSTRUCTION.** 120 × 120 canvas, 12 unit safe area on all sides. Outline stroke 5 units in ink, round caps and round joins, applied to the silhouette and the few interior lines only. Corner radius 6 to 12 units. Objects rest on an implied ground line at y = 96 with one soft elliptical contact shadow at 14% ink.

**DEPTH.** Depth comes from one hard offset and nothing else. Duplicate each filled shape, offset it exactly +5 x and +6 y, fill it solid ink, and place it behind. One light source, upper left, the same angle for every icon and for the wordmark. No soft shadows anywhere.

**COLOUR.** Ink `#1B1410`, paper `#FBF6EC`, kopi `#8C4F2B`, teh `#F4883A`, tile `#1F9E78`, enamel `#58C8D8`, punch `#FF3D6E`. Three fills maximum per icon plus ink and paper. Punch is for one accent per screen, never for a whole icon. Do not use blue-violet. Do not use Zeke's palette.

**MOOD.** Friendly, confident, a little cheeky. The warmth of a neighbourhood coffee shop with the precision of good software. Hand-drawn in feel, geometric in fact.

**MOTION, per icon.** One 2.4 second loop at 60 fps, transparent background. One primary verb that matches the user's own action:

| Icon | The verb |
|---|---|
| QR tent | the tent tilts and a cyan light bar sweeps down it |
| Kopi cup | the cup breathes and three steam curls rise and fade |
| Coin stack | three coins drop and land in sequence, 0.18 s apart |
| Card | it flips once on Y |
| Receipt | it unrolls, then a green tick stamps it |
| Paper plane | it flies out and the next one slides in from behind |
| Wallet | two cards rise out of the billfold and settle |
| Table clip | it takes a knock and wobbles to rest |

The primary gesture overshoots once then settles. A second element lags 0.18 s behind the first. Never spin, never pulse for decoration, never loop a gesture that implies waiting. Honour `prefers-reduced-motion` by holding the last frame.

**DELIVER.** Each icon twice.

1. Inline SVG, 120 × 120 viewBox, no style block, every fill either a CSS custom property or a flat hex, stroke on a class named `.ln`, target 2–4 KB, animation in external CSS.
2. Lottie JSON exported with Bodymovin: shape layers only, no images, no expressions, no effects, `ddd = 0`, 60 fps, 144 frames, 500 × 500, target under 35 KB.

**NEVER.** No gradients. No blur. No 3D. No isometric cubes. No neon. No glass. No lens flare. No rocket, smiley or padlock. No batik or hibiscus. No drop shadow that is not the exact +5/+6 offset. No colour outside the seven above.

---

## Prompt B — image-model version

Image models ignore file formats, sizes, class names and animation. They also drift badly across a batch, so **prompt one icon at a time** and keep the style block identical every time. Swap only the first line.

```
A single flat 2D vector icon of a kopi cup on a saucer, seen straight on.

Screen-printed risograph poster style. Bold black outline, round corners,
solid flat fills, no gradient, no blur, no 3D, no texture, no shading.
Depth comes from one hard offset shadow: an exact duplicate of each shape
in solid near-black, shifted slightly down and to the right. One light
source from the upper left.

Colours only: warm brown-black #1B1410, cream #FBF6EC, coffee brown
#8C4F2B, orange #F4883A, green #1F9E78, cyan #58C8D8.

Centred on a plain cream background, generous margin, nothing cropped.
Friendly and confident, a neighbourhood coffee shop drawn with the
precision of good software.
```

Swap the first line for each of the eight:

- `a QR code table tent standing on a small base`
- `a kopi cup on a saucer`
- `a stack of three coins seen slightly from above`
- `a payment card seen straight on`
- `a till receipt with a torn zigzag bottom edge`
- `a paper plane folded from a receipt`
- `a billfold wallet with two cards standing up out of it`
- `a metal table-number clip showing the number 7`

Then: vectorize the result, rebuild it on the 120 × 120 grid, and apply the +5/+6 offset by hand. The model will not get the offset exact, and will not keep stroke weight consistent across eight images — that is the part you fix in code.

---

## Which to use

| You want | Use |
|---|---|
| These icons, in the app | Neither. The SVG already exists in `public/icons-preview.html` |
| A polished pass by a real illustrator | Prompt A |
| Lottie files for the hero | Prompt A, part 2 |
| To explore a different look first | Prompt B, one icon at a time |
