# Splashz icons — 3D sculptural (the live brief)

Decided 11 Dec 2026. Supersedes `PROMPT.md` (flat "Kopitiam Electric") and `PROMPT-isometric.md` (glossy product render). Both parked, not deleted. The isometric test at `iso.html` survives as the **nav glyph tier**, section 7.

Slush is the **quality benchmark, not the template**.

---

## 1. References, and what each is for

All three are saved in `refs/`.

| File | What it is | Use it for |
|---|---|---|
| `03-sculptural.gif` | An orange torus with a blue liquid ribbon weaving through it, 362 px, 12 frames, 170 KB | **This is the direction.** Form language, material, the two-colour contrast, the motion feel |
| `02-kopitiam-electric-2.webp` | The "Kopitiam Electric 2.0" board — eight literal objects, palette, motion storyboard | The **motion storyboard** and the palette swatches only |
| `01-glossy-objects.webp` | The earlier eight-object sheet | Nothing. Superseded |

### Two warnings about `02-kopitiam-electric-2`

**It is the direction you moved away from.** Cup, card, wallet, receipt, table clip — literal objects, which is what "sculptural, abstract shapes" replaced. Its genuinely useful part is the 2.4 s motion storyboard (idle → tilt up → light sweep → overshoot → settle), which is a good beat structure and worth keeping.

**It puts the Z-and-splash mark on every single icon** — the cup, the coins, the card, the receipt, the plane, the wallet. That is the thing you rejected: *"there's a Z, and then there's a three pane like splash water. I don't want that."*

**Settled 11 Dec 2026: the mark stays out.** No logo, no Z, no droplet cluster on any asset, ever. The brand mark lives in the app chrome and on the landing page, not on the illustrations. Reject any generation that puts it back, however good the rest of it looks.

---

## 2. The thesis

The reference sets are all collections of **nouns** — a cup, a wallet, a rocket, a piggy bank. Splashz should be a set of **verbs**, because you are not a wallet that holds things. You are the place money **changes form**: pay USDC, the bill is priced in RM, MYRC lands in the café's own wallet, nobody held it in between.

No other wallet can use that subject. That is why this set can look like nothing else.

`03-sculptural.gif` already *is* this idea, which is why it works: a fixed form with liquid passing through it. That is a picture of a non-custodial payment. Keep that structure and the whole set writes itself.

Liquid is the **material**, never a mark.

## 3. Materials

Two, in contrast, every icon:

1. **The structure** — a solid form with a deep gloss, like poured resin or thick acrylic. Saturated, not white. Visible specular highlight running along its curves.
2. **The money** — translucent liquid with real volume, lit from within so it glows where thickest, casting coloured light onto the structure where they meet. Viscous and heavy, with a few separated droplets trailing it.

The reference gets this right: the orange ring reads as a solid object, the blue ribbon reads as something moving through it. **Two materials, two colours, one form.** Never three.

> I had proposed matte bone ceramic for the structure. The reference you picked is gloss-on-gloss, so the brief follows the reference. Matte would be the more unusual choice and is the one thing worth testing once.

## 4. Palette

One structure hue and one liquid hue per icon, always a hot/cold pair so the two materials never muddle.

| Pair | Structure | Liquid | For |
|---|---|---|---|
| **A** | Molten orange `#FF7A1A` | Electric cobalt `#1B3FE0` | Pay, Send — the reference pair |
| **B** | Cobalt `#1B3FE0` | Chartreuse `#C8FF32` | Scan, Receive |
| **C** | Violet `#7B3FE4` | Chartreuse `#C8FF32` | Swap, Split |
| **D** | Chartreuse `#C8FF32` | Magenta `#FF4569` | Earn, Cash out |

Chartreuse `#C8FF32` and magenta `#FF4569` are lifted from the "Splashz Electric" swatches on the `02` board, so this stays inside the palette you have already approved.

**The one hard rule about blue.** The board's blue is `#2455FF`, which is within a hair of `--accent` (`#2463eb`) — the colour of every button in the app. If the illustrations use it, buttons stop reading as the most tappable thing on screen. So the illustration cobalt is `#1B3FE0`: visibly deeper and more saturated, clearly a different element. Never use `#2455FF` or `#2463eb` in an asset.

## 5. The eight subjects

Abstract sculpture. No cups, cards, wallets, receipts, coins, bags or rockets.

| Icon | The sculpture | Pair |
|---|---|---|
| **Scan** | A standing arch. A flat blade of liquid passes through the opening and leaves changed | B |
| **Pay** | Two offset rings. One arc of liquid crosses from the first to the second | A |
| **Swap** | Two interlocked rings, liquid circulating through both, entering one hue and leaving another | C |
| **Earn** | A deep open vessel, liquid risen most of the way, one drop about to land | D |
| **Send** | A curved ramp launching a droplet, the droplet airborne with a ribbon trailing behind | A |
| **Receive** | A wide funnel, liquid pouring in and pooling in the bowl below | B |
| **Split** | A wedge dividing one incoming stream cleanly into three | C |
| **Cash out** | A plinth with a round aperture, liquid draining through it and gone | D |

---

## 6. The prompt

**One icon per request. Transparent background. Never a sheet.** Keep the style block byte-identical and change only the first line and the two hues.

```
A single abstract 3D sculpture representing <ACTION>, floating.

FORM. Sculptural and architectural — not an object and not a character.
No faces. No literal props: no coins, cards, wallets, receipts, cups,
bags, safes or rockets. It should read as a piece of modern sculpture
that happens to describe a financial action.

MATERIALS. Exactly two, in contrast.
  1. The structure: a solid form in deep glossy resin, <STRUCTURE HUE>,
     saturated and heavy, with a crisp specular highlight running along
     its curves. Not matte, not clay, not metal, not chrome.
  2. The money: translucent liquid in <LIQUID HUE> with real volume, lit
     from within so it glows where thickest and throws coloured light
     onto the structure where they touch. Viscous and heavy, with two or
     three separated droplets trailing it. Never thin, watery or a spray.

CAMERA. Three-quarter view from slightly above, the form turned a few
degrees to the left. Identical on every icon. No dramatic angle, no
dutch tilt, no close crop.

LIGHT. A soft key from the upper left, a cooler fill from the lower
right, a faint rim along the top edge. High-end studio product
photography. Not cinematic, not moody, not neon.

PALETTE. Only the two hues above. No white structure, no grey, no third
colour, and no blue near #2455FF.

FINISH. Premium and physical, with the weight of a real object. NOT a
cartoon, NOT a sticker, NOT a game asset, NOT inflatable, NOT clay.
No gradient background, no iridescence, no chrome, no holographic
sheen, no neon rim light, no particles, no sparkles, no lens flare.

NO BRANDING. No logo, no emblem, no monogram, no letter mark, no Z, no
splash or droplet-cluster motif, no swoosh, on any surface. No text, no
letters, no numbers.

OUTPUT. Transparent background, square, centred, generous margin,
nothing cropped. A single asset, not a sheet.
```

Per icon, substitute:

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

### Consistency protocol — this decides quality more than the wording

1. **Get Scan perfect first.** Everything else is judged against it.
2. **Stay in one chat.** Never a fresh chat per icon.
3. **For icons two to eight, attach Scan** and say: *"Same style, same camera, same two materials, same lighting. New subject: &lt;ACTION&gt;."*
4. **Never ask for a sheet.**
5. **Reject and regenerate on any of**: a visible logo or Z, a cartoon face, chrome, iridescence, a gradient background, a baked-in drop shadow, or a camera angle that does not match Scan.
6. **Keep the raw 2048 px PNGs.** Downscaling is reversible; regenerating is not.

---

## 7. Pipeline — measured, not estimated

| | Measured | The plan |
|---|---|---|
| **Asset weight** | I sliced your `01` sheet and re-encoded it: **1575 KB as PNG → 473 KB as WebP, 59 KB average per icon.** | Ship WebP at 2× display size. 59 KB each is fine for eight. |
| **GIF is out** | `03-sculptural.gif` is **170 KB for 12 frames** at 362 px. The earlier one was 337 KB. | Never ship GIF. No alpha, banding, and eight of them is multiple MB. |
| **24 px** | Gloss and translucency are unreadable at nav size. | **Two tiers.** The flat isometric set in `iso.html` holds to 44 px and themes via CSS variables — that is the nav and list-row tier. |
| **Themes** | The hues are baked into the render. | Correct for illustrations. The themed layer is the nav tier. |
| **I cannot draw these** | Hand-written SVG cannot do translucent liquid. All three image connectors here are gated — Vercel 401, Higgsfield needs a plan, Kling needs a membership. | You generate in ChatGPT; I build everything around them. |

### Motion, in order of cost

Keep the `02` board's beat structure — **idle → tilt up → light sweep → overshoot → settle, 2.4 s** — at every tier. It is a good spec and it came from the original brief.

1. **CSS on the still asset.** Float out of phase, stagger on mount, tilt on hover. Costs nothing, no new art. **Built and running at `/icons-motion.html`** using your `01` assets as stand-ins, so you can judge it now.
2. **WebM + HEVC MP4 pair with alpha.** A real 2.4 s loop, ~80–200 KB, two encodes because Safari needs HEVC. Worth it for the two or three icons that earn it.
3. **A 3D artist.** The only route to true fluid simulation. Park until after the hackathon.

`prefers-reduced-motion` holds the first frame at every tier.
