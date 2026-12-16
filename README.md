# Splash Pay

**Jupiter lets you pay a shop. Splash lets the shop get paid in ringgit stablecoins, with no fees, and keep earning on it.**

Splash Pay is a non-custodial mobile web payments app on Solana, by Move Labs Tech Sdn Bhd (Malaysia). A customer scans a café's table QR, orders and pays in USDC. CoinGecko prices the ringgit bill and checks liquidity, and Jupiter swaps the USDC to MYRC straight into the café's own wallet. The café sees the order in seconds and can move its takings to Earn. **Splash never holds your money**: every money movement is a transaction the user signs in their own embedded wallet.

Built for the CoinGecko x Superteam "Long Tail" hackathon, Consumer Apps track.

- Live link: **https://splashz.vercel.app** - the landing page. "Open Splashz" opens the app.
- The app itself: **https://splashz-wallet.vercel.app** - sign in there, not on the landing page. Privy keeps its
  session per origin, so the two addresses do not share one; the landing's button points straight at the app.
- 3-minute video: _added at submission_

The deploy runs on Solana **devnet** with judge mode on, so a judge can click through every flow without funding a
mainnet wallet. The demo shop is labelled "Demo shop by Move Labs" on every screen.

## Run it in judge mode (devnet, under 5 minutes)

Judge mode runs on Solana devnet with a faucet-funded wallet and a shop labelled **"Demo shop by Move Labs"**. No database setup is needed: with `DATABASE_URL` empty, the app uses an embedded Postgres (PGlite) in `.data/`, migrated and seeded on first use.

1. Install Node 22+ and pnpm, then run `pnpm install`.
2. Copy `.env.example` to `.env.local`. Keep `NEXT_PUBLIC_SOLANA_CLUSTER=devnet` and `NEXT_PUBLIC_JUDGE_MODE=true`.
3. Set `NEXT_PUBLIC_PRIVY_APP_ID` (and `NEXT_PUBLIC_PRIVY_CLIENT_ID`) from a free Privy app with Solana embedded wallets on. Everything else is optional:
   - `COINGECKO_API_KEY`: a Demo key works.
   - `HELIUS_RPC_URL`: without it, the public devnet RPC is used.
4. Run `pnpm dev` and open http://localhost:3000 at phone size (390×844).
5. Sign in, copy your address from **Receive**, and fund it with devnet USDC from https://faucet.circle.com (Solana devnet).
6. Open the demo shop's table QR link: `/m/kopi-corner/t/4`. Order, approve, and watch `/shop/kopi-corner` (the café's phone) show the order.

Checks: `pnpm check` (lint, typecheck, unit tests) and `pnpm test:e2e` (Playwright at 390×844, light and dark).

## How the CoinGecko API is used

Every figure in the app comes from CoinGecko. All calls are made server-side with a short cache and a last-good fallback that is shown with its timestamp, so an outage never blanks a screen or invents a price. "Price data by CoinGecko" appears wherever prices show.

Amounts are shown in one of **twelve display currencies**, defaulted from the browser's region. The ledger is unchanged: every stored amount is still sen, and a display currency is a lens over it, never a second copy. Conversion pivots through USDC with both legs taken from one cached call, so the two halves can never be minutes apart, and a screen with no rate says so rather than printing a figure.

| Where | Endpoint |
|---|---|
| Checkout quote and every stored amount | `/simple/price` (usd, myr) |
| The twelve display currencies, in one call | `/simple/price?ids=usd-coin&vs_currencies=…` |
| Peg checks for MYRC, USDC and USDT | `/simple/price`, `/coins/{id}/market_chart` (7 days) |
| Any-token "Convert to USDC?" safety (price and pool liquidity) | `/simple/token_price/solana`, `/onchain/networks/solana/tokens/{mint}` |
| Market: top coins, Solana, stablecoins, coin detail charts | `/coins/markets` (+ categories), `/coins/{id}/market_chart` |
| Coin images | the `image` field, loaded at runtime (no logos are bundled) |

## How Solana is used

- **Solana Pay references:** each order gets a fresh reference key and an `SPL-<orderId>` memo. The server finds the payment by reference and verifies that the shop's balance rose by the order total.
- **`splash_pay` Anchor program** (`programs/splash-pay`): pass-through only.
  - `pay` moves tokens with `transfer_checked` from the customer's own account to the shop's own account, in the same transaction as the Jupiter swap.
  - A server-signed payment intent is checked through the Ed25519 precompile.
  - A per-shop bitmap settles each order exactly once.
  - The program owns no token accounts.
- **`@solana/kit`** transactions: the server builds and simulates every transaction, and the client only signs.
- **Privy embedded wallet** with Google, email and passkey sign-in (Apple once `NEXT_PUBLIC_PRIVY_APPLE_ENABLED=true`), and sponsored fees.
- **Jupiter** Swap (USDC to MYRC into the café's account, and Convert to USDC) and **Jupiter Lend** Earn (USDC deposit and withdraw).
- **Helius** RPC and webhooks for incoming deposits, with sanctions screening (US Treasury OFAC list) before Splash uses deposited money.

## What's real and what's coming soon

| Feature | Status |
|---|---|
| Café checkout in USDC, swapped to MYRC into the café's wallet | Real |
| Café orders and takings feed | Real |
| Send to @handle | Real |
| Add money: receive, deposit detection, screening, Phantom linking, Convert to USDC | Real |
| Cash out to my own Hata / BLOX account | Real (sends to your own exchange address) |
| Earn on Jupiter Lend (USDC) | Real |
| Security: sign-in methods, backup prompt, export key via Privy | Real (Privy) |
| Light and dark (Kopi Night) themes | Real |
| Market, coin detail, peg checks | Real CoinGecko data |
| Display currency: twelve currencies across Home, Assets and Market | Real |
| Buy / Sell on a coin page | Honest refusal until an exchange is configured (`EXCHANGE_API_BASE`, `EXCHANGE_API_KEY`, `EXCHANGE_API_SECRET`); "Buy on a regulated exchange" works today |
| Practice trading account | Off by default (`DEMO_TRADING_ENABLED`). Live prices, real arithmetic, money that does not exist - labelled as such on every screen, and no order is placed |
| Split the bill at a café table | Real: one open order per person, each with its own code and its own ledger bit |
| Assets and asset detail, Recipients | Real (your wallet's tokens; contacts you have paid) |
| Grow: Explore yields, vault detail | Real DeFiLlama and Jupiter Lend data |
| Me: profile, @handle, photo | Real (the photo stays on this phone); .sol names, invites and Pay from Earn are coming soon |
| Shops on Splash and shop pages | Real (shops that joined; the demo shop is labelled) |
| Business: shop set-up | Real: owners apply in the app, a Splash admin approves at `admin.splashz.xyz`, and the shop goes live once it is registered on-chain. Business documents and owner ID are coming soon |
| Zeke drafts (typed); speak and upload | Typed drafts are real; speak needs `OPENAI_API_KEY` and upload needs `ANTHROPIC_API_KEY` on the server, otherwise the app says "Not set up on this server" |
| DuitNow shops, card top-up, Apple Pay, MoneyGram, bank cash-out, Splash Card, Shariah funds, Verify once, Zeke's allowance | Coming soon (no simulated payouts) |

**Mainnet:** every P0 money flow must pass an RM5 mainnet smoke test before the demo. Status: _not yet run_.

## Going to mainnet

Follow [docs/MAINNET_RUNBOOK.md](docs/MAINNET_RUNBOOK.md): server env, Privy fee sponsorship, the database, the on-chain setup (`pnpm mainnet:setup` prints unsigned transactions; the repo never reads a keypair) and the RM5 smoke test for every P0 flow.

## Carried over, not counted

This repository's history starts on 5 Dec 2026. Anything ported from earlier Move Labs projects will be listed here; nothing is listed yet.

## Attribution

- Price data by [CoinGecko](https://www.coingecko.com).
- Icons: [Phosphor](https://phosphoricons.com). Font: Geist.

Payments are provided with a licensed payments partner (in progress). Splash never holds your money.
