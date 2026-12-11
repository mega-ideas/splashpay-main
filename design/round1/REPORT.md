# Round 1 report: fixes, cuts, nav

Branch `ui/round1-realism`, four commits (A, B, C, and a fix found while taking the after screenshots). Not pushed.

## Commands run and results (final code, `df0d604`)

| Command | Result | Log |
|---|---|---|
| `pnpm check` (lint, typecheck, Vitest) | passed; 792 unit tests in 72 files | `logs/check.txt` |
| `pnpm test:e2e` (builds, then light + dark at 390×844) | 678 passed, 0 failed, 12.4 min | `logs/e2e-full.txt` |
| `playwright test --grep @screens` | 28 passed, 2 skipped (the private design preview isn't in this checkout) | `logs/screens.txt` |
| `devices` spec (part of the full run) | passed, incl. the new 320 px nav-target test | `logs/e2e-full.txt` |
| gitleaks on `3e3baec..HEAD` | 4 commits scanned, no leaks | — |

After the CI fixes (commit on top of `df0d604`, see "CI on the PR" below):

| Command | Result | Log |
|---|---|---|
| `pnpm lint`, `pnpm typecheck` | clean | — |
| `TZ=UTC pnpm test:e2e` (fresh build, server clock in UTC like CI, browser in Asia/Kuala_Lumpur) | 677 passed; 3 failed: the new hydration test twice (a broken `` in its own regex, the page was right) and a pre-existing race in `zeke.spec` | `logs/e2e-cifix.txt` |
| `playwright test theme.spec zeke.spec devices.spec` after fixing those two tests, same build | 80 passed, 10 skipped | `logs/e2e-cifix-rerun.txt` |

Not run: an RM5 mainnet smoke test (no money flow changed). The Scan tab's active ring can't be seen in the app because `/scan` has no nav (see below).

## Before and after screenshots

`before/{light,dark}/` is main before round 1; `after/{light,dark}/` is `df0d604`. Same spec, same fixtures, 390×844 unless named otherwise.

| Screen | before | after |
|---|---|---|
| Home | `home.png`, `home-full.png` | same names: no Scan in the header, balance opens Assets, nav Home · Scan · Earn · Card · Trade |
| Earn | `grow.png`, `grow-full.png` | same names: "Put your USDC to work", RM 1,000 example, one small rate line |
| Card | `card.png`, `card-full.png` | same names |
| Market | `market.png`, `market-full.png` | same names: Coins · Stablecoins only, no Spot/Perpetual switch |
| More sheet | `more.png`, `more-full.png` | same names: 16 live tiles, no Soon badges |
| Me with What's next | — (didn't exist) | `me.png`, `me-whats-next.png` |
| Nav at 320 px | — | `nav-320-pay.png`, `nav-320-trade.png` |
| Themes, card design, print sheet | `theme-*.png`, `card-design-*.png`, `print-codes.png` | same names |

## CI on the PR (mega-ideas/splashpay-main#1)

The first CI run on the PR failed two jobs that were already failing on every run of `main`:

- **anchor build and LiteSVM tests**: `rustup could not choose a version of cargo … no default is configured`. The `solanafoundation/anchor:v1.0.2` image installs rustup, cargo and the Solana tools under `/root`, but GitHub Actions sets `HOME=/github/home` inside job containers, so rustup looked for a toolchain in the wrong home. Fix: `RUSTUP_HOME` and `CARGO_HOME` set on the job (`.github/workflows/ci.yml`). Not verifiable locally (no Docker daemon running); CI verifies it.
- **Playwright E2E**: `theme.spec` "Midnight paints the Home hero" failed in both projects, "an unknown saved theme falls back to Clean" and five `devices.spec` sizes were flaky. The CI traces log React error #418 (text hydration mismatch) on Home. Cause: Home is prerendered at build time and the greeting ("Good morning" …) was computed during render from `new Date().getHours()`, so the HTML carried the build machine's hour (UTC on CI) while the phone computed its own (Asia/Kuala_Lumpur in the tests). On that mismatch React throws the server HTML away and re-renders, which strips the `data-palette` and `js` the boot script put on `<html>`: the theme is lost and the hero goes plain. The same happens on Vercel (UTC) for real users. Fix: the greeting is client-only (`useSyncExternalStore`, server snapshot "Hello"). The devices flake was the Coins widget filling in after the test had already scrolled to the bottom; `measure()` now waits until the page stops growing. New regression test in `theme.spec`: Home hydrates with no hydration error and `<html>` keeps its theme.

## B1: every "Soon" hit and what happened to it

Grep run before the cuts: `grep -rn "Coming soon\|\"Soon\"\|>Soon<\|soon: true\|ComingSoon" src`.

| Where | What it was | Bucket | Action |
|---|---|---|---|
| `app/more/page.tsx` Swap, Bills | tiles, not links | entry point | removed |
| `app/more/page.tsx` Split bill | tile, not a link | entry point | rendered only when `SPLIT_ENABLED` (href `/split`) |
| `app/more/page.tsx` Funds → `/grow/funds` | tile with Soon badge | entry point | removed; route is a 404 unless `FUNDS_ENABLED` |
| `app/more/page.tsx` Verify once → `/me/verify` | tile with Soon badge | entry point | removed (the page itself stays, scan answer pages link to it) |
| `app/more/page.tsx` Splashz Card | tile with Soon badge | live concept screen | badge removed |
| `app/more/page.tsx` Zeke's allowance → `/zeke/allowance` | tile with Soon badge | entry point | removed; route is a 404 unless `ZEKE_ALLOWANCE_ENABLED` |
| `app/more/page.tsx` Deposit | tile | copy | renamed "Add" |
| `me/me-screen.tsx` Invite friends card | disabled button | entry point | removed |
| `me/me-screen.tsx` Points, Community, Notifications rows | rows with Soon chip | entry point | removed |
| `me/me-screen.tsx` Verify once row, "ID not verified" chip | links to `/me/verify` | entry point | removed |
| `me/me-screen.tsx` | — | new | "What's next" row opens a sheet listing Split the table, Pay from Earn, Verify once, Zeke's allowance, Splashz Card, Swap; last line "Dates aren't set. We'll tell you in the app when each one is ready." |
| `me/me-sheets.tsx` HelpSheet Contact support | row with Soon chip | entry point | removed |
| `me/me-sheets.tsx` PaymentSheet Pay from Earn, Crypto details, Zeke's allowance | rows with Soon chip | entry point | removed; Daily limit no longer links to verification |
| `me/photo-screen.tsx` Use an NFT from my wallet | disabled row | entry point | removed |
| `screens/assets.tsx` Fiat tab "RM and USD accounts" | tab panel | entry point | tab list removed, crypto list only |
| `screens/assets.tsx` Shariah funds shortcut | link to `/grow/funds` | entry point | replaced with an Add shortcut |
| `screens/add-money.tsx` "Card or Apple Pay" row | disabled row | entry point | not rendered when card top-up is off |
| `add/card-topup.tsx` "Buy USDC with your card" section | section with Soon chip | entry point | renders nothing when the flag is off |
| `screens/add-recipient.tsx` Malaysian bank tab | tab with Coming soon card | entry point | tab list removed, Splashz user form only |
| `screens/recipients.tsx` "Pay a bank account by DuitNow" | card | entry point | removed |
| `screens/send.tsx` "Malaysian bank account" radio | disabled radio | entry point | removed; the Send-to card says Splashz user to Splashz user |
| `screens/cash-out.tsx` Cash at MoneyGram row | disabled row + `MONEYGRAM_ENABLED` | entry point | removed, flag deleted from `env.ts` and `.env.example` |
| `screens/cash-out.tsx` "Straight to my bank" | disabled radio | entry point | removed |
| `screens/link-wallet.tsx` MetaMask, Binance Web3 Wallet | disabled buttons | entry point + brand names | removed from the list (Phantom only) |
| `business/forms.tsx`, `lib/activity.ts` "Binance Web3 Wallet" labels | text | brand name | label falls back to "Linked wallet" |
| `lib/exchanges.ts` "Binance TH" | Thai exchange row | brand name | removed |
| `zeke/zeke-sheets.tsx` "A friend's Splashz QR" | disabled attach option | entry point | removed |
| `zeke/zeke-sheets.tsx` "Preview Zeke's allowance" | link | entry point | removed |
| `home/widgets.tsx` P2P market widget | widget, off by default | entry point | widget and id removed |
| `home/widgets.tsx` Discover "Spot or perpetual" | copy | depends on perps flag | "Spot coins" when perps are off |
| `app/business/page.tsx` Treasury card | disabled Verify business + chip | entry point | removed; intro line no longer mentions Treasury |
| `business/shop/details` "Business bank account" | card with chip | entry point | removed |
| `business/shop/menu-photo` "Snap your menu, Zeke drafts it" + Take a photo | disabled button | entry point | replaced by a plain "Type your menu" heading |
| `card/family-cards.tsx` "Add a family card · coming soon" | disabled button | entry point | removed |
| `screens/security.tsx` Verify once row | link to `/me/verify` | entry point | removed |
| `screens/security.tsx` Face ID for every payment | info row, not tappable | information | kept |
| `screens/grow.tsx` Pay from Earn card | disabled Discover card | entry point | removed |
| `screens/grow.tsx` Shariah funds card | link to `/grow/funds` | entry point | removed |
| `screens/grow.tsx` Stake SOL (flag off branch) | disabled card | entry point | renders nothing when the flag is off |
| `grow/bits.tsx` PayFromEarnCard; `grow/your-earn.tsx` | card | entry point | removed |
| `grow/explore.tsx` compare-only vaults, "Deposits coming soon" | 5 DeFiLlama rows | entry point | Explore rewritten: Earn on USDC and Stake SOL only |
| `lib/yields.ts` VAULTS | Kamino ×3, Ondo, JL USDT | data | trimmed to Jupiter Lend USDC; cut slugs are 404s |
| `grow/vault-detail.tsx` InfoVault | "Add funds · coming soon" | entry point | removed |
| `trade/perps-screen.tsx` Long / Short + "Trading inside Splashz is coming soon" | buttons | entry point | removed permanently; one secondary "View on Jupiter Perps" behind the risk sheet |
| `app/(tabs)/trade/perps` | route | flag | 404 unless `PERPS_ENABLED` |
| `trade/trade-home.tsx` Perpetual card, level card, LevelGate, Collectibles door | cards | flag | perps parts only with `PERPS_ENABLED`; Collect door only with `COLLECT_ENABLED` |
| `market/market-screen.tsx` Spot/Perpetual switch, Stocks tab | nav + tab | flag | switch only with perps; Stocks only with `STOCKS_ENABLED` (`?segment=stocks` opens Coins) |
| `market/coin-detail.tsx` "Trade perps" | button | flag | only with `PERPS_ENABLED` |
| `app/(tabs)/trade/collectibles` | ComingSoon page | flag | 404 unless `COLLECT_ENABLED`; Collect nav tab hidden |
| `app/grow/funds` | ComingSoon page | flag | 404 unless `FUNDS_ENABLED` |
| `app/zeke/allowance` | ComingSoon page | flag | 404 unless `ZEKE_ALLOWANCE_ENABLED` |
| `app/scan/solana-pay`, `scan/local-qr-soon.tsx`, `app/scan/page.tsx` result subtitles | answers to a scan | answer | kept, with the next step |
| `app/me/verify` "Start · coming soon" | page reached from scan answers | answer | kept, no longer in any menu |
| `app/me/sns` "Finding it in your wallet… is coming soon" | note under "Bought a name?" | answer | kept |
| `app/(tabs)/zeke` Zeke-off page, `app/grow/stake` flag-off page, `server/stake.ts` | flag-off states | answer | kept |
| `business/application-status.tsx` checks "Coming soon" | status of a check the user asked about | answer | kept |
| `lib/limits.ts` "Verify once (coming soon) to raise it" | limit error reason | limits (out of scope) | left as is, flagged below |
| `me/me-list.tsx`, `motion/stagger-tiles.tsx`, `lib/config.ts` | comments | — | unchanged (stagger-tiles must not change) |

## Files changed per part

**Part A, `54d8b4c` Fix invisible switch pills, nav overlap and developer text on screen**
`src/app/globals.css`, `components/business/owner-session.tsx`, `components/glass/bottom-nav.tsx`, `components/me/me-screen.tsx`, `components/screens/{add-money,add-recipient,asset-detail,assets,link-wallet,recipients,security,send}.tsx`, `components/wallet/wallet-provider.tsx`, `components/zeke/zeke-screen.tsx`; tests `copy`, `devices`, `me`, `pills`, `security`.

**Part B, `ba01528` Cut dead ends: no Soon entry points; perps, stocks and collect behind flags; no unsigned partner names**
`.env.example`; `src/server/env.ts`, `src/server/flags.ts` (new), `src/lib/{config,activity,exchanges,yields}.ts`; pages `(tabs)/layout.tsx`, `(tabs)/market/page.tsx`, `(tabs)/trade/{page,perps/page,collectibles/page}.tsx`, `business/page.tsx`, `business/shop/{details,menu-photo}/page.tsx`, `cash-out/page.tsx`, `grow/{explore,funds}/page.tsx`, `more/page.tsx`, `zeke/allowance/page.tsx`; components `add/card-topup`, `business/forms`, `card/family-cards`, `glass/bottom-nav`, `grow/{bits,explore,vault-detail,your-earn}`, `home/widgets`, `market/{coin-detail,market-screen}`, `me/{me-screen,me-sheets,photo-screen,whats-next (new)}`, `screens/{add-money,add-recipient,assets,cash-out,grow,home,link-wallet,recipients,security,send}`, `trade/{perps-screen,trade-home}`, `zeke/zeke-sheets`; e2e specs `add, assets, business, card-design, cash-out, coins, copy, grow-more, grow, home-motion, link, market, me, recipients, security, send, shell, trade, zeke`; unit `grow-summary, home-widgets, yields`.

**Part C, `275839b` Nav: Home, Scan, Earn, Card; Earn leads with your money**
`components/glass/bottom-nav.tsx`, `components/screens/{grow,home}.tsx`; e2e `devices, grow, screens, shell`; unit `home-widgets`.

**Fix, `df0d604` Nav: paint the pills above the backdrop fade; scope two Earn locators**
`components/glass/bottom-nav.tsx`; e2e `assets`, `shell`.
Found from the after screenshots: the fade Part A put behind the nav (so page text never shows between the pill and the round button) is a positioned sibling with a z-index, and it painted over the pills. Pointer events pass through it and every box and visibility check passed, so no test caught it; the first after screenshots had no nav at all. The pills now sit above the fade, and shell.spec checks both the stacking order and a pixel inside the pill against one beside it.

## Not done, and why

- `src/lib/limits.ts:37` still says "Verify once (coming soon) to raise it" in the daily-limit error reason. Limits are on the don't-touch list, so the copy stays; it only appears when a send is over the limit.
- The Scan tab's active ring (3 px `--accent-soft`) is wired in `bottom-nav.tsx`, but `/scan` is a full-screen camera page outside the tabs layout, so the nav isn't on screen there. The ring shows only if Scan ever renders with the nav.
- Nothing pushed. Branch `ui/round1-realism` has the three commits on top of `3e3baec`. Run gitleaks before the push.
- No money flow changed, so no RM5 mainnet smoke test was run or needed.

## After the merge (11 Dec 2026)

PR mega-ideas/splashpay-main#1 merged into `main` at `8fb4494` once all four CI checks passed on `3cb433f` (Playwright, anchor build and LiteSVM tests, gitleaks, web). Local `main` fast-forwarded to it.

**Devnet top-up.** `DEVNET_TOPUP_ADDRESSES` isn't set in `.env.local`, so the script was run on the wallet the dev session signs in with (`mF7J637…67Wbc`): 0 SOL, 20 USDC. The public devnet RPC faucet is closed, no Helius or fallback RPC URL is configured, and both web faucets sit behind a captcha, so the top-up has to be done by hand (faucet.solana.com, faucet.circle.com). Sky reported a top-up; that address still read 0 SOL / 20 USDC afterwards, so the funded address is still to be confirmed.

**Verification on `main` (8fb4494), before the landing page:**

| Check | Result | Log |
|---|---|---|
| `pnpm check` (lint, typecheck, unit) | clean; 72 files, 792 tests passed | `logs/post-merge-check.txt` |
| `pnpm test:e2e` (fresh production build, light and dark, 390×844) | 680 passed, 50 skipped, 0 failed, 18.7 min | `logs/post-merge-e2e.txt` |

The first e2e attempt hit the 5-minute web-server timeout because `next build` shared the CPU with the Rust compile in Docker; `E2E_SERVER_TIMEOUT=1500000` fixed the rerun. Nothing in the app changed between the two attempts.

**Landing page (new).** The motion preview in `design/preview` is now the landing page, served by the app at `/landing`:
- source stays `design/preview/src/splashz-preview.src.html`; `pnpm landing:build` (`design/preview/build.mjs`) writes `public/landing/index.html` and copies the art to `public/landing/art/`; the old generated `design/preview/splashz-preview.html` is gone;
- `next.config.ts` rewrites `/landing` to that file; art paths are absolute (`/landing/art/…`) so they resolve at `/landing`;
- every "Open app" / "Open Splashz" button links to `/welcome`, the existing sign-up and sign-in screen (Google, Apple, email, passkey, "Look around first"), which sends signed-in people on to Home. The dead `wallet.splashz.xyz` links are gone;
- copy: title "Splashz: pay cafés in stablecoins", meta description and OG tags, "Screens show sample data" instead of "Design preview with sample data";
- test: `tests/e2e/landing.spec.ts` (Open app links, no stale links or wording, absolute art that returns 200, `/welcome` shows the sign-in dialog). Passed in light and dark against the dev server; screenshots in `screens/landing-390.png`, `screens/landing-1280.png`, `screens/welcome-390.png`;
- the old static preview server on port 8765 and its tunnel were stopped: the page lives in the app now.

**Final results, landing page included (branch `feat/landing-page`, PR mega-ideas/splashpay-main#2):**

| Check | Result | Log |
|---|---|---|
| `pnpm lint`, `pnpm typecheck` | clean | — |
| `pnpm test:e2e` (fresh build with the landing page, light and dark) | 682 passed, 50 skipped, 0 failed, 14.4 min | `logs/landing-e2e.txt` |
| `pnpm program:build` + `pnpm program:test` (Docker, `solanafoundation/anchor:v1.0.2`) | anchor build OK, IDL unchanged, 45 Rust tests passed (3 + 42 + 0), 0 failed | `logs/post-merge-program.txt` |
| gitleaks on `origin/main..HEAD` | no leaks | — |
| RM5 mainnet smoke test | not run: no money flow changed | — |

Docker Desktop started on this run, so the program job that CI alone had covered before is now verified locally too. The two e2e runs and the Rust build shared the CPU, which is why the first e2e attempt timed out and the Rust test build took 25 minutes; none of that is a code problem.
