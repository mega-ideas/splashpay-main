# Round 2 design review — Splashz white fintech

14 December 2026. Covers `3cb433f` (end of round 1, 6 Dec) to `3b91403`, on
`main`, pushed. 84 commits.

Round 1 was a clean-up: cut the dead ends, make the nav honest, stop the app
claiming things it could not do. Round 2 is the design system itself — the
white fintech look from D45–D49 — plus the five screens that did not exist on
6 December.

---

## 1. What the app looks like now

**Clean on a light grey page.** White cards, a soft accent glow at the top,
flat icon tiles in one accent colour, big amounts with small dimmed decimals.
Every colour is a token in `src/app/globals.css`; no component holds a hex.
The one exception is the standalone landing in `public/` and
`design/preview/`, which is not part of the app shell.

**Four themes, two schemes.** Clean, Lime, Midnight and Coral, each in light
and dark, on `data-palette` separate from `data-theme`. Theme blocks carry
tokens only — fonts, radii, page colour, accent, button, card gradient. The
single structural difference is Midnight's dark Home hero, driven by
`--hero-bg`. The choice is saved in `user_prefs` and a `splashz-theme` cookie
and applied in `<head>` before paint, so there is no flash.

**One nav, two modes.** A floating pill: Pay is Home · Scan · Earn · Card with
Trade set apart on the right; Trade is Perps · Markets · Collect with Pay set
apart on the left. Earn stays a Pay tab — only Trade and Markets switch mode.
From 1024px a side rail replaces the pill with the same two groups. Scan is
the lit hero in Pay mode; its camera screen is dark in both themes.

**Motion.** `action-motion.ts` and `stagger-tiles.tsx` are untouched, as D49
requires. `[data-rise]` is the single entrance pattern: 16px up, fade in,
staggered, with a CSS failsafe if the script never runs.
`prefers-reduced-motion` turns all of it off.

---

## 2. Screens added or rebuilt since 6 December

| Screen | State | Notes |
|---|---|---|
| Home | rebuilt | No Scan in the header, no wallet address, balance opens Assets. Wears the card's colour; the action row answers a touch. |
| Markets | rebuilt | Full-height coin list, one picker instead of a tab bar. Live CoinGecko, attributed. |
| Coin detail | rebuilt | Chart, stats, and the honest "no perps button" when the flag is off. |
| Trade → Perpetual | new | Market data decoded from Jupiter's own Custody accounts on mainnet. Reads only: no Long or Short button, a risk warning, and a link out. |
| Earn | rebuilt | Leads with your money. Live Jupiter Lend rate, 30-day average, source and date on every rate. |
| Earn → Explore | extended | Where the same coin pays elsewhere on Solana; vaults with a risk read-first. |
| Earn → Funds | new | Four real tokenized bond funds (Ondo USDY, BlackRock BUIDL, VanEck VBILL, Invesco USTB) with DeFiLlama rates and a link to each issuer. Splashz cannot buy them and says so. No Shariah fund is invented: there is none on Solana, and the screen says that too. |
| Earn → Save & Win | new | The economics modelled in full, labelled a prototype on every panel. |
| Earn → Stake SOL | new | JupSOL (D50). |
| Zeke | rebuilt | Three languages, voice, and a face with moods. |
| Card | extended | Concept with sample data, five colourways, optional NFT from the user's own wallet. |
| Desktop | fixed | A real column on a laptop instead of a stretched phone. |
| Landing | new | `/landing`, five-tile bento, the Splashz mark drawn in the colour of its surface. |

---

## 3. The three judgement calls worth defending

**Perpetual shows numbers and no button.** Jupiter Perps has no public HTTP
API, so the screen decodes the Custody accounts directly and always from
mainnet, whatever cluster the rest of the app is on. It would have been easier
to add a Long/Short button against Jupiter's own UI. It is not there because
Splashz has not built, tested or taken responsibility for a leveraged order
path, and a button that hands you to someone else's venue mid-flow is a dead
end wearing a live coat.

**Funds link out rather than buy.** Splashz is not a dealer in securities.
Three of the four funds are qualified-purchaser only; one, USDY, is open with
no minimum. The screen states each fund's access, its minimum where one is
published, and carries the same Shariah sentence Earn uses — these pay coupon
interest on government debt, so "Interest-based, not Shariah-compliant in our
assessment" is the honest label, not the softer "no SC ruling yet".

**Save & Win ships off.** The strategy paper's own launch gate allows a
clearly labelled no-money prototype only until the legal classification is
settled. So the screens model the programme — yield split 60/30/5/5, rewards
50/30/20, balances weighted by time rather than by snapshot, rounding
residuals to the reserve — and nothing moves money, no vault is deployed, and
four conditions are printed on the page as the things that must happen first.
It is on for the demo build and off everywhere else.

---

## 4. The copy rules the design has to carry

Every one of these is in the shipped UI, not just in CLAUDE.md:

- "Splashz never holds your money", on Earn and on every money screen.
- The card banner: "Concept with sample data. Splashz Card isn't available",
  with the non-custodial fine print. No borrow button, never "Credit" or
  "Loan".
- MYRC is never called Shariah compliant. A Shariah label needs an SC ruling
  with its meeting and date; "No SC Shariah ruling yet" is stated as the
  absence of a verdict, not as a verdict.
- Every rate says "variable", with its source and the date it was read.
- No third-party logos. Coin images come from the CoinGecko API at runtime,
  with "Price data by CoinGecko" attribution.
- The payments partner is "a licensed payments partner" and is never named.
- Shop names are fictional, or the real café; the fallback is labelled "Demo
  shop by Move Labs" on every screen.

---

## 5. What was checked, and what was not

Run on the current tree, 14 December:

| Check | Result |
|---|---|
| `pnpm lint` | clean |
| `npx tsc --noEmit` | clean |
| `npx vitest run` | 960 passed, 80 files |
| `pnpm next build` | compiled |
| `playwright test zeke` | 38 passed, light and dark |
| `playwright test save-win grow` | 47 passed |
| `playwright test grow-more` | 30 passed |
| `playwright test shell` | 108 passed |
| `playwright test trade market coins shell` | 184 passed |
| gitleaks over the changed files | no leaks |
| `playwright test` (full suite) | 760 passed, 68 skipped, 0 failed, 14.3 min |
| `playwright test shell devices pills trade` (after the nav icons) | 134 passed |
| Browser, 390×844, light and dark | Home, Earn, Funds, Save & Win, Trade, Markets, Zeke, and the nav in both modes |

The full suite found exactly one real failure, and it was a leftover rather
than a regression: `pills.spec` still looked for Market's segment `tablist`,
which the picker replaced. The test was rewritten for the new shape — the
trigger names the list and holds its label at 4.5:1, and the chosen row in the
menu carries a background its neighbours do not. (It is held to that rather
than to a contrast ratio because `--accent-soft` is a solid hex in light but
16% alpha in dark, and compositing it against the glass behind would be
guesswork.)

**Not run, and it matters:**

- **No RM5 mainnet smoke test has been run on any P0 flow.** Café checkout,
  add money, send, cash out and Earn deposit have never moved real money. This
  is the real gate before anything is claimed as working, and it is still
  open. Nothing in round 2 changed a money path — Perpetual reads, Funds link
  out, Save & Win holds nothing, Zeke drafts and never pays — but the P0 flows
  themselves remain unproven on mainnet.
- **Zeke's own screen cannot be opened without a Privy session**, so its three
  languages and its moods are covered by tests (184 unit, 38 E2E) rather than
  by a pair of eyes in a browser.

---

## 6. Open, in the order it would be worth doing

1. **The RM5 mainnet smoke test**, which gates everything else.
2. **Split the table** (D53) and **Pay from Earn** (D52), the two P1 items
   marked must-ship.
Done since this report was first written: the eight nav icons were drawn and
all eight are in the nav - five tabs, both mode buttons, and the Scan hero -
and the full E2E suite has now been run twice.

The icons forced one token decision worth recording. A drawn icon carries its
own colour, so it cannot sit on a solid field of that same colour: on
`--accent` the blue-violet glass loses its brackets. The mode buttons dropped
`mode-btn-tile` and became the button face themselves; the Scan hero kept its
chip but changed the fill to `--accent-soft`, with a solid `--accent` active
ring. Five fills were compared on the real nav surface in both schemes -
`design/round2/scan-hero-options.png`. The cost is that Scan is no longer the
one block of solid accent in the bar, so the hero is quieter than it was.

---

## 7. Flag state

`.env.example` ships everything off except `VOICE_ENABLED` and
`ZEKE_ENABLED`. The demo machine's `.env.local` — gitignored, never committed
— additionally turns on `PERPS_ENABLED` and `SAVE_WIN_ENABLED`. Both are
pinned to `"false"` in `playwright.config.ts`'s `serverEnv`, so the suite
keeps asserting the flag-off shape (404s, no nav entry, no link) and the tests
stay about the code rather than about whoever's machine is running them.
