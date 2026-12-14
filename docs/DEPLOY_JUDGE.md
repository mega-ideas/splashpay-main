# Splashz — what to look at, and what is real

Splashz is a non-custodial payments app for Malaysian cafés. A customer scans
the QR on the table, orders, and pays in USDC. CoinGecko prices the ringgit
bill, the swap lands in the café's own wallet, and the café sees the order in
seconds.

**Splashz never holds your money.** There is one on-chain program and it owns no
token account: it moves tokens from the customer's own account straight to the
café's, in a transaction the customer signs in their own wallet.

## Running on devnet

| | |
|---|---|
| Network | Solana devnet |
| Program | `AptZmeXqyaNeLEcLrBqer7nU8kRob6zYNvFsuGM8DPA7` |
| Explorer | https://explorer.solana.com/address/AptZmeXqyaNeLEcLrBqer7nU8kRob6zYNvFsuGM8DPA7?cluster=devnet |
| Wallet | Privy embedded, sign in with Google, Apple, email or passkey |

To spend, the wallet needs devnet USDC: https://faucet.circle.com, pick Solana
Devnet, paste the address shown in the app under Add money.

## The thing worth seeing

The café flow, end to end:

1. Open the shop link or scan a table QR.
2. Add items. The bill is in ringgit, because that is what a café charges.
3. Pay. Choose USDC, or any other token the wallet holds.
4. Watch the café side: the order appears, with the transaction behind it.

Two details that are easy to miss:

- **The bill is priced in ringgit and settled in a token.** Rates come from
  CoinGecko, server-side, cached, with the last good value kept if the API
  blinks. Every amount is an integer in the smallest unit; nothing is a float.
- **Paying with an unfamiliar token runs checks first.** Liquidity, holder
  concentration, how long the pools have traded, buy/sell balance, mint and
  freeze authority. The verdict gates the pay button: tokens that fail are not
  offered at all, and a middling one needs an explicit acknowledgement before
  the button unlocks. The decision is taken again on the server, because the
  phone's copy of it can be edited by whoever is holding the phone.

## What is a concept, and says so on screen

These exist to show where the product goes. Each is behind a flag, each is
labelled in the UI, and none of them simulates money moving.

- **Splashz Card** — a design, with sample data. Nothing is issued, and there is
  no borrowing.
- **Cash accounts** — what the wallet is worth in USD, GBP, EUR, CAD, SGD and
  AUD, at live rates. Holding those currencies needs a licensed banking partner
  and a licence of our own, and we have neither, so the panel says exactly that
  and shows no account number at all.
- **Cross-chain deposits** — USDC arrives from other chains through CCTP today.
  Native BTC, NEAR or SUI need a bridge, which is marked as coming.
- **KYC** — design only. Splashz collects no identity data.

Nothing in the app fabricates a payout, a card, or an approval.

## Honest limits

- Devnet has no real swap liquidity, so paying with a token other than the
  settlement one cannot be exercised there. The code path is the same on
  mainnet; it is marked where it is not live.
- Shop names are fictional unless a real café signed up. The fallback is
  "Demo shop by Move Labs", labelled on every screen.
- Earn is interest-based. We say so, and we do not call it Shariah-compliant.

Price and market data by CoinGecko.
