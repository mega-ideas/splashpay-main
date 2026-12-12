# Splashz icons — glossy isometric (chosen direction)

Supersedes `PROMPT.md`, which described the flat "Kopitiam Electric" direction. That one is parked, not deleted.

**The change requested:** keep the style exactly. Remove the brand marks from the objects — the three splash droplets and the Z swoosh. No logo on anything.

---

## 1. Fastest path — paste into the existing ChatGPT thread

The style is already locked in that conversation, so a correction beats a new prompt.

```
Regenerate the whole set with one change: remove all branding from the
objects. No logo, no emblem, no monogram, no letter mark, no droplet or
splash motif, no swoosh, no stripe-of-colour brand mark — on any surface
of any object. The cup, the card, the wallet, the receipt, the QR stand,
the table-number card and the paper plane must all be unbranded, plain
objects.

Keep everything else identical: same glossy isometric style, same camera
angle, same lighting, same blue and lime-green palette, same soft contact
shadows, same white background.

Keep the green floral pattern on the kopi cup — that is a real cup
pattern, not a logo.
```

The floral cup is worth protecting explicitly. It is the one detail that makes the set Malaysian rather than generic, and a blanket "remove decoration" instruction will strip it.

---

## 2. Full prompt — for a fresh chat

Generate **one icon per request**. Asking for all eight at once is what makes the camera angle and gloss drift between them. Keep the style block byte-identical each time and change only the first line.

```
A single glossy isometric 3D icon of <OBJECT>, floating, seen from a
three-quarter view slightly above.

STYLE. Polished product-render illustration. Smooth bevelled edges,
glass and brushed-metal materials where they suit the object, crisp
specular highlights, gentle rim light. Clean and premium, like an app
store icon rendered in 3D, not a photograph and not a cartoon.

CAMERA AND LIGHT. Same every time: three-quarter isometric view from
slightly above, object turned a few degrees to the left. One key light
from the upper left, a soft fill from the right, one soft contact shadow
directly beneath the object. No dramatic angles, no horizon, no scene.

COLOUR. Cobalt blue #2463EB and lime green #C6F36A as the accents,
against white, warm grey and brushed silver. Gold only for coins.
Saturated and bright, never pastel, never neon.

NO BRANDING. The objects are plain and unbranded. No logo, no emblem,
no monogram, no letter mark, no droplet or splash motif, no swoosh, no
brand stripe, on any surface. No text, no letters, no numbers, except
where the object itself names one (the table-number card reads 7).

FRAMING. Centred, generous margin, nothing cropped. Transparent
background.
```

Swap `<OBJECT>` for each of the eight:

| # | `<OBJECT>` |
|---|---|
| 1 | an acrylic QR-code table tent standing on a brushed metal base |
| 2 | a white porcelain kopitiam coffee cup with a green floral pattern, on a matching saucer, filled with milky coffee |
| 3 | a stack of three gold coins, plain and unstamped |
| 4 | a blue payment card with a gold chip and a contactless symbol |
| 5 | a curled white till receipt with grey printed lines and a green tick |
| 6 | a folded white paper plane |
| 7 | a blue leather billfold wallet with two cards standing out of it |
| 8 | an acrylic table-number card showing the number 7 on a chrome stand |

---

## 3. What this direction costs, and the fix

The style is settled. These are the consequences to plan around, not reasons to change it.

| | Reality | What we do |
|---|---|---|
| **File size** | The GIF you have is **337 KB for one icon** at 362 px, 12 frames. Eight of those is ~2.7 MB. | Ship stills as WebP (~40–80 KB each). Animate only the two or three that earn it. |
| **Reads at 24 px** | It does not. Gloss and bevel turn to mush at nav size. | A separate flat glyph set for the bottom nav and list rows. Slush does exactly this too. |
| **Themes** | Blue and lime are baked into the render, so they will not recolour for Midnight or Coral. | Correct for illustrations. The themed layer is the flat glyph set, which uses CSS variables. |
| **Animation** | GIF is the worst option — no alpha, banding, huge. | Lottie cannot do this gloss. Use WebM/HEVC pairs, or an animated WebP, or keep them still. |

**Good news on the palette.** Blue `#2463EB` and lime `#C6F36A` are not off-brand — they are almost exactly your existing tokens. `--accent` in the Clean theme is `#2463eb`, and `--btn-primary` in the Lime theme is `#c6f36a`. The set you generated already matches the app.

### The resulting two tiers

- **Illustrations** — these eight. WebP, used large: Home hero, empty states, onboarding, success screens, the landing page. Fixed palette, and that is fine.
- **UI glyphs** — 24 px, bottom nav and list rows, themed via CSS variables. `@phosphor-icons/react` is already in the stack and covers most of them.

That split keeps the look you picked without breaking the nav or the themes.
