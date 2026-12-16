# Splashz (repo: splashpay-main)

The app is called **Splashz** (decision D44). The repo and the `splash_pay` program keep their names.

Non-custodial mobile web payments app on Solana, by Move Labs Tech Sdn Bhd (Malaysia). Built for the CoinGecko x Superteam "Long Tail" hackathon, Consumer Apps track. Submit by 15 Dec 2026 daytime MYT (hard close 16 Dec 07:59 MYT).

The hero: a customer scans a café table QR, orders, pays in USDC; CoinGecko prices the RM bill and checks liquidity; Jupiter swaps to MYRC straight into the café's own wallet; the café sees the order in seconds and can move takings to Earn.

## Read first

- `private/Splash_Pay_Solana_build_spec.md`: scope, priorities, routes, data model, flows, theme tokens (section 7a), tests. **Source of truth.**
- `private/Splash_Pay_Solana_CEO_review.md`: decisions D1–D58 and failure modes. D44–D58 (6 Dec) change the name, look, nav, Zeke, Grow, themes and Card.
- `private/Splash Pay Solana hackathon build.md`: research and the day-by-day calendar.
- The "Splash Pay mobile v7" design canvas (49 screens): structure, copy and states for every screen, plus the 6 Dec changes in spec section 0a.
- The look is **Splashz white fintech** (below and spec section 7a). References: `design/splashz/*.png` and the "Splashz preview" artifact Sky shares.
- The old glass PNGs are retired; don't copy their look.

`private/` is in `.gitignore`. Never commit it, quote it in commits, or copy partner details out of it.

## Hard rules

- **No secrets in git.** Use `.env.local` only; `.env.example` has keys with empty values. Never print, log or paste a key. Run gitleaks before every push.
- **Never touch keys.** Don't create, read, request or handle private keys or seed phrases, and don't sign or deploy. Sebastian deploys with his own credentials. If a step needs a key, stop and say which env var is needed.
- **Don't name the payments partner** anywhere in this repo: code, comments, README, commits, UI copy. Say "licensed payments partner".
- **Nothing fabricated.** Anything not real sits behind a flag and shows "Coming soon". There's no simulated DuitNow payout, card or KYC.
- **Non-custodial.** Splashz never holds user funds. The one on-chain program (`programs/splash-pay`, decision D43 below) is pass-through: it owns no token accounts and moves money only from the signer's account straight to the shop's own account. Every money movement is a transaction the user signs in their Privy embedded wallet.
- **Money is integers** in the smallest unit (sen, token base units). Never floats.
- **Collect no ID data.** KYC is design-only.
- **No third-party logos.** Coin images load from the CoinGecko API at runtime, with "Price data by CoinGecko" attribution.
- **Shop names** are fictional, or the real café that signed up. The fallback is "Demo shop by Move Labs", labelled on every screen.
- **Copy:**
  - The app is "Splashz". Say "Splashz never holds your money".
  - Never write "Pay a supplier".
  - Never call MYRC "Shariah compliant".
  - Funds are by a "Licensed fund manager".
  - The card is a concept with sample data (D51):
    - the banner reads "Concept with sample data. Splashz Card isn't available";
    - fine print: "Splashz is a non-custodial interface: it doesn't lend, set rates or hold your assets."
    - Never "Splashz Credit" or "Loan", and no borrow button.
  - Shariah labels (D54):
    - SC ruling with meeting and date;
    - "No SC Shariah ruling yet" isn't a verdict;
    - Earn is "Interest-based, not Shariah-compliant in our assessment".
  - Rates are "variable", with source and date.

## Stack

- Next.js (App Router) and TypeScript, Tailwind with CSS variables, Geist, `@phosphor-icons/react`.
- Privy embedded Solana wallet with Google, Apple, email and passkey sign-in, and sponsored fees.
- `@solana/kit`, Helius RPC and webhooks, a second RPC as fallback.
- Jupiter Swap API and Jupiter Lend Earn API.
- CoinGecko API (server-side cache 30–60 s, last-good fallback) and DeFiLlama.
- Postgres (Neon or Supabase), Vercel, Sentry.

Tokens (mainnet allowlist):

| Token | Mint |
|---|---|
| USDC | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` |
| MYRC | `myrcAs6bpP2g5oGHZ3qpgrfZQAFkbo9KUHdqYDXMjGv` (checked 5 Dec 2026: classic SPL Token, 6 decimals, has a freeze authority, so `register_mint` needs the FREEZE_AUTHORITY acknowledgement; USDC needs it too) |
| USDT | `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB` (verify) |

## D43: the splash_pay program

Added 5 Dec 2026 at the owner's request for a strong Rust backend. It supersedes "no custom on-chain program" in D6, and it keeps the non-custodial rule:

- `pay` moves tokens with `transfer_checked` from the customer's own account to the canonical ATA of the shop's registered `settlement_wallet`, plus an optional fee to the configured fee account, in the same transaction. The program never owns a token account.
- The server signs a 132-byte payment intent with `SPLASH_INTENT_SIGNER_SECRET`. That key holds no funds and can't move any: a customer still has to sign and pay. The program checks it through the Ed25519 precompile.
- A per-shop bitmap ledger settles each order exactly once. Mints must be allowlisted; Token-2022 transfer fees and hooks are refused.
- `initialize` only works for the program's upgrade authority. Sebastian deploys and runs `anchor keys sync` with his own key. The build script deletes any generated keypair.
- Build and test with `pnpm program:build` and `pnpm program:test` (Docker, `solanafoundation/anchor:v1.0.2`).

## Build order

1. Theme tokens (Splashz white fintech, spec 7a) and base components: `Sheet`, `BottomNav`, `Orb` (icon tile), `PillButton`, `Amount`. Clean is the default theme, in light and dark via CSS variables (System / Light / Dark), no flash on load. Lime, Midnight and Coral are token blocks (D56).
2. Café checkout paid in USDC: Solana Pay reference + memo `SPL-<orderId>`, simulate, approve sheet, verify by reference and the shop's balance change.
3. Café orders and takings feed.
4. Add money and receive, deposit detection, "Checking" state, link wallet (Phantom, signed message).
5. Send to @handle.
6. Cash out to my Hata / my BLOX (saved own-exchange address and memo, first send capped at RM 20).
7. Earn: Jupiter Lend deposit and withdraw; café "Move today's USDC to Earn".
8. Settings → Security: sign-in methods, export key via Privy, backup prompt. Settings → Appearance.
9. P1 starts only after an RM5 mainnet smoke test passes on every P0 flow:
   - must ship: Pay from Earn (D52), Split the table (D53 — **shipped 15 Dec 2026**: `SPLIT_ENABLED` on, a bill divides into one
     real open order per person, each with its own Solana Pay code and its own ledger bit, so the program settles each share
     exactly once and needed no change. Shares are `orders.split_group_id/_index/_ways`; there is no parent row);
   - then: Market tab (D48), Zeke button on every screen (D47), Themes (D56), Stake SOL as JupSOL (D50), Shops, Zeke drafts;
   - P2: Design your card with five colours (D57) and an NFT from the user's wallet (D58).

## 16 Dec 2026: the app stops being Malaysia-only

- **Display currency.** Amounts are shown in one of twelve currencies (`src/lib/currency.ts`), defaulted from the
  browser's region and saved in `user_prefs.display_currency` plus a `splashz-currency` cookie. The ledger is
  unchanged: every stored amount is still sen, and a display currency is a lens over it, never a second copy.
  `useMoney()` converts through USDC as the pivot (`/api/fx`, one cached CoinGecko call for all twelve), and when a
  rate is missing the screen says so instead of showing a figure. The MYR/USD toggles on Home and Assets are gone;
  a currency chip opens the picker, and Me → Display currency holds the same list.
- **Market** reads in that same currency, so the coin list and the balance can never disagree on one phone. Its own
  MYR/USD toggle is gone, the screen is called Market (it said Trade), the Spot/Perpetual switch has left it, the
  lists are visible tabs rather than a dropdown, and the search field is on top at every width instead of hiding
  behind a floating button on phones.
- **Split the bill** moved to the top of the pay screen, above the token picker: how many of us is a decision the
  table makes before anyone picks what to pay in.
- **The Market screen asks two questions with two controls.** Which market you are in - spot or perpetuals - is the
  title (`Market ▾`), because it names the screen. Which list you are looking at inside it - All, Shariah, Stable,
  Stocks - is a chip in the header beside Activity and Zeke. Tokenized stocks reads like a third mode and is not
  one: it is a list that exists under both, so folding it into the mode menu would put the same word in two places
  meaning something different in each. Picking Perpetuals goes to `/trade/perps`, a real screen behind
  `PERPS_ENABLED`; with the flag off the option is named, marked "Coming next" and unpickable, which is also how
  Stocks behaves while `STOCKS_ENABLED` is off. Both menus are opaque, not glass: they open over a dense list of
  prices, and a translucent panel puts two sets of numbers in the same place.
- **The practice account** (`DEMO_TRADING_ENABLED`, off by default) fills against the live CoinGecko price with the
  same integer arithmetic as the rest of the app and remembers the result in `demo_accounts` / `demo_positions`.
  It is not a simulated exchange dressed up as a real one: every screen that shows it says the money is not real
  and no order is placed, the server prices every fill itself rather than trusting the browser, and a configured
  exchange makes `/api/demo-trade` refuse so the two can never both be live. It is kept in ringgit rather than the
  display currency, because converting a practice balance through a second rate would print a number matching
  neither the ledger nor the price it filled at. `tests/unit/demo-trade.test.ts` holds it to the one rule that
  matters: buy then sell at one price and the account is where it started, to the sen.
- **Buy and Sell** on a coin page open one sheet that asks `/api/exchange`. Splashz holds no exchange credentials,
  so `src/server/exchange.ts` answers `connected: false` with a sentence the screen shows, and points at "Buy on a
  regulated exchange", which works today. The base URL is `EXCHANGE_API_BASE` rather than a constant: writing an
  unchecked URL here would be a fabrication with a plausible shape, and the first person to trust it would be the
  one placing an order. Nothing is quoted, filled or charged until all of `EXCHANGE_API_BASE`, `EXCHANGE_API_KEY`
  and `EXCHANGE_API_SECRET` are set, over https.

## 16 Dec 2026: the landing page and the app get separate addresses

- **Two hosts, one deployment.** `splashz.vercel.app` serves the landing page at `/`; the app answers on
  `splashz-wallet.vercel.app`. `src/proxy.ts` tells them apart by host, with the decision in
  `src/lib/landing-host.ts` beside the admin rule it sits next to. Host rather than path: moving the app under
  `/app` would have renamed every route in it and every link, redirect and test that names one, to change which
  address a visitor types.
- **`wallet.splashz.vercel.app` is not obtainable.** Vercel reserves `*.vercel.app` subdomains and refuses it with
  403 on every plan, so the app's host is `splashz-wallet.vercel.app` for now. It is one variable, `WALLET_HOST`:
  on a real domain, `wallet.splashz.app` needs no code change. Rebuild the landing with `LANDING_APP_URL` to match.
- **One origin owns sign-in.** Privy keeps its session per origin, so anyone who signed in on the marketing host
  would reach the wallet signed out. Everything but `/` on the marketing host is therefore redirected (307, not
  308 - a permanent redirect would outlive `WALLET_HOST` in every browser that saw it) to the same path on the
  app's host, and the landing's "Open Splashz" names that host outright. The APIs, the build output, files and
  `/landing` itself are never redirected, and neither is the admin host, which `adminRouting` has already judged.
  A redirect keeps the printed table QR codes under `/m` working, since the path survives the hop.
- **The screen is Sign in,** at `/sign-in`. "Welcome to Splashz." named a screen whose only job is signing you in,
  and the landing page does the welcoming. `/welcome` still answers, redirecting: it is the address the earlier
  landing pages and the QR material were built against, and a printed link cannot be reissued.
- **Unset `WALLET_HOST` and the app answers at `/` everywhere,** which is what a local run and the end-to-end
  suite want; a local host stays on the app even when it is set, so configuring it cannot quietly replace the app
  you are working on.

## Design system: Splashz white fintech (D45–D49)

Replaces Calm solid and Aurora glass (6 Dec 2026). Spec section 7a has the tokens and the five-style table.

**Tokens**
- Tokens live in `src/app/globals.css`. Components use tokens only, never raw hex.
- **Clean** is the default theme. **Lime, Midnight and Coral** are themes the user picks in Profile → Theme (D56). Each works in light and dark.
- Use `data-palette="clean|lime|midnight|coral"` on `<html>`, separate from light and dark. Theme blocks hold tokens only (fonts, radii, page colour, accent, button, card gradient). Midnight's dark Home hero is the one structural difference, driven by `--hero-bg`.
- Save the theme in `user_prefs` and a `splashz-theme` cookie, and apply it in `<head>` before paint.
- Take theme and card colours from spec 7a, not from the preview. Lime, Coral and Electric were shifted off other brands' exact colours. Never name another brand in the UI.

**Surfaces**
- White cards on a **plain white page** (15 Dec 2026). The soft accent glow across the top is gone: `--page-glow` is `none` in every theme,
  which is what the body rule in `globals.css` still composes, so setting it per theme brings the glow back.
- Flat icon tiles, one accent colour, big amounts with small dimmed decimals.
- One floating nav bar of **five flat tabs** (`src/components/glass/bottom-nav.tsx`): Home, Market, Scan (the lit hero), Earn, Card. This is
  the shape D48 asked for. It replaced a two-mode pill, on 15 Dec 2026, that showed Pay tabs with a button swapping the whole set for Trade
  tabs: nobody has to learn that the bar has modes, and no tab is reachable only by first switching mode. Scan's accessible name is "Scan to
  pay". Collect and the Trade mode are gone; `/trade` is still a route.
- Sheets slide over a dimmed screen.

**Zeke (D47)**
- A sparkle button at the top right of every screen header.
- Home keeps the "Ask Zeke" bar.
- The floating Zeke is a Settings toggle, off by default.

**Motion (D49)**
- Keep `src/components/motion/action-motion.ts` and `stagger-tiles.tsx` unchanged.
- Home actions: Add, Receive, Send, More. Cash out lives in More.
- `prefers-reduced-motion` turns animation off.

**Card (D51, D57, D58)**
- Concept with sample data. "Design your card" offers five colours: Clean, Electric, Lime, Midnight, Coral. Until the user picks, the card follows the theme.
- Optional NFT on the right middle of the card, from the user's own wallet only:
  - Helius DAS `getAssetsByOwner`, rendered from `cdn_uri`;
  - verified collections, still images, source ≤ `CARD_NFT_MAX_MB` (20);
  - no NFT names or links on the card;
  - ownership re-checked when Card opens.
- No file uploads. "Join the waitlist" saves the design; nothing is issued.

**Layout**
- The Scan camera screen is dark in both themes.
- Mobile first at 390×844. Touch targets are at least 44px.

## How to work

- Small commits with clear messages. A test for every behaviour: unit tests (Vitest) for money math, order state, parsers and verify logic; Playwright E2E at 390×844 in both themes.
- Before calling something done:
  - run lint, typecheck and tests;
  - open the flow in the browser in light and dark;
  - for money flows, say whether it has passed an RM5 mainnet smoke test.
  Never claim a check you didn't run.
- Ask before adding a dependency that touches keys or signing, changing the data model, or adding a screen that isn't in the spec.
