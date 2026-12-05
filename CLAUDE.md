# Splash Pay (splashpay-main)

Non-custodial mobile web payments app on Solana, by Move Labs Tech Sdn Bhd (Malaysia). Built for the CoinGecko x Superteam "Long Tail" hackathon, Consumer Apps track. Submit by 15 Dec 2026 daytime MYT (hard close 16 Dec 07:59 MYT).

The hero: a customer scans a café table QR, orders, pays in USDC; CoinGecko prices the RM bill and checks liquidity; Jupiter swaps to MYRC straight into the café's own wallet; the café sees the order in seconds and can move takings to Earn.

## Read first

- `private/Splash_Pay_Solana_build_spec.md`: scope, priorities, routes, data model, flows, theme tokens (section 7a), tests. **Source of truth.**
- `private/Splash_Pay_Solana_CEO_review.md`: decisions D1–D42 and failure modes.
- `private/Splash Pay Solana hackathon build.md`: research and the day-by-day calendar.
- The "Splash Pay mobile v7" design canvas (49 screens): structure, copy and states for every screen. The look is Calm solid (below).
- `design/aurora-light/G01–G14.png`, `design/aurora-dark-kopi-night/K01–K14.png` and `design/glass_flow_1–4.png`: layout and flow references from the earlier glass look.

`private/` is in `.gitignore`. Never commit it, quote it in commits, or copy partner details out of it.

## Hard rules

- **No secrets in git.** Use `.env.local` only; `.env.example` has keys with empty values. Never print, log or paste a key. Run gitleaks before every push.
- **Never touch keys.** Don't create, read, request or handle private keys or seed phrases, and don't sign or deploy. Sebastian deploys with his own credentials. If a step needs a key, stop and say which env var is needed.
- **Don't name the payments partner** anywhere in this repo: code, comments, README, commits, UI copy. Say "licensed payments partner".
- **Nothing fabricated.** Anything not real sits behind a flag and shows "Coming soon". There's no simulated DuitNow payout, card or KYC.
- **Non-custodial.** Splash never holds user funds. The one on-chain program (`programs/splash-pay`, decision D43 below) is pass-through: it owns no token accounts and moves money only from the signer's account straight to the shop's own account. Every money movement is a transaction the user signs in their Privy embedded wallet.
- **Money is integers** in the smallest unit (sen, token base units). Never floats.
- **Collect no ID data.** KYC is design-only.
- **No third-party logos.** Coin images load from the CoinGecko API at runtime, with "Price data by CoinGecko" attribution.
- **Shop names** are fictional, or the real café that signed up. The fallback is "Demo shop by Move Labs", labelled on every screen.
- **Copy:**
  - Say "Splash never holds your money".
  - Never write "Pay a supplier".
  - Never call MYRC "Shariah compliant".
  - Funds are by a "Licensed fund manager".
  - The card is "Issued by a licensed partner" and is never called non-custodial.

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

1. Theme tokens and base components first: `GlassCard`, `Sheet`, `BottomNav`, `Orb`, `PillButton`, `Amount`. Then light and dark (Kopi Night) via CSS variables, System / Light / Dark, with no flash on load.
2. Café checkout paid in USDC: Solana Pay reference + memo `SPL-<orderId>`, simulate, approve sheet, verify by reference and the shop's balance change.
3. Café orders and takings feed.
4. Add money and receive, deposit detection, "Checking" state, link wallet (Phantom, signed message).
5. Send to @handle.
6. Cash out to my Hata / my BLOX (saved own-exchange address and memo, first send capped at RM 20).
7. Earn: Jupiter Lend deposit and withdraw; café "Move today's USDC to Earn".
8. Settings → Security: sign-in methods, export key via Privy, backup prompt. Settings → Appearance.
9. P1 starts only after an RM5 mainnet smoke test passes on every P0 flow: Market, Shops, Zeke drafts.

## Design system: Calm solid

Replaced Aurora glass on 5 Dec 2026 at the owner's request: the glass look was too shiny. This supersedes spec section 7a's glass recipe and orb gradients. Spec 7a's colour roles and type still apply.

- Tokens live in `src/app/globals.css`. Components use tokens only, never raw hex.
- Plain ground (`--bg-base`), solid cards with a 1px hairline border, flat tinted icon circles (`Orb`), a solid primary button, and one solid gold accent (the Scan button). No glow, blur, gloss or gradients.
- The class names `.glass`, `.orb` and `GlassCard` are kept for history; they draw solid, flat surfaces.
- Screen structure and copy follow the frozen v7 canvas ("Splash Pay mobile v7"); the PNGs in `design/` show the old glass look and are layout references only.
- `prefers-reduced-motion` turns animation off.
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
