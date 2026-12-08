# Splashz strategy: why people use it, and the road to 1M users

8 Dec 2026. A working plan, not a promise. Partner names stay in `private/`; this file says "licensed payments partner" and "licensed card issuer".

## 1. Why someone needs Splashz (and not "another wallet")

A normal crypto wallet asks people to care about crypto. Splashz shouldn't. It's a **money app that happens to run on stablecoins**, and it does three things people already do every day:

1. **Pay where they eat.** Scan the café table QR, order and pay in one go. No waiter, no card machine, no queue. The café gets ringgit (MYRC) in its own wallet in seconds. Nobody else does "order + pay + settle" in one scan for small cafés.
2. **Hold digital dollars.** USDC is a US-dollar account that works across borders, held in your own wallet. Banks in the region charge for USD accounts and FX; Splashz doesn't hold your money and doesn't add an FX fee.
3. **Watch it grow daily.** Money sitting in Earn shows what it made **today**, ticking, and since your last visit. That's the reason to open the app every morning.

**What only Splashz has, together:** non-custodial (we never hold money), table-QR ordering for cafés, MYRC settlement, Shariah status from the SC (ruling, meeting and date) on every coin, and regional reach (one app for MY, ID, TH, PH, SG, VN).

## 2. The social angle (what we're missing today)

Payments spread person to person. Ideas in order of value:

| Idea | Why it pulls people in | Status |
|---|---|---|
| **Split the table** (D53) | One person scans, the others pay their share by @handle. Every split invites 2–5 new people. | P1, must ship |
| **@handles and pay links** | `splashz.app/@aisyah` to get paid; works in WhatsApp. | Handles exist; links next |
| **Family cards** | A parent funds a child's card, sets limits, sees spending. Families join together. | Concept on Card tab |
| **Café regulars** | "You've had 9 coffees at Kopi Corner"; the café can thank regulars. | Idea |
| **Invite a café** | Users nominate their favourite café; we sign it up. Café = distribution. | Idea |

Rule: no fake activity, no leaderboards of other people's money.

## 3. Daily return (Grow)

Built now: **Earned today, so far** (live counter in USDC, ≈ RM), **since your last visit**, and **a full day at today's rate**. All labelled as estimates at today's variable rate, with the source and date; the deposit Jupiter Lend reports stays the real figure. Earn stays labelled "Interest-based, not Shariah-compliant in our assessment".

Next: a morning summary (opt-in notification): "Your Earn made RM 0.42 yesterday", and a weekly line ("This week: RM 2.91"), both from real position snapshots once we store them (needs a data-model change, so ask first).

## 4. Money in: what if a user has fiat?

| Route | How | Status |
|---|---|---|
| Debit card, Apple Pay, Google Pay | Privy's fiat onramp. A licensed card provider charges the card, does its own ID check, sends USDC to the user's own wallet. | Built behind `NEXT_PUBLIC_CARD_TOPUP_ENABLED`, mainnet only, "Coming soon" until switched on |
| Local exchange (Hata, Luno, Indodax, Bitkub, PDAX, Coinhako…) | Buy with local money, withdraw to Splashz. | Live (guides + "Buy on a regulated exchange") |
| Bank transfer to a virtual account | The licensed payments partner issues a named account; incoming MYR converts to MYRC/USDC into the user's wallet. | Needs the partner |

Note: the Stripe route through Privy covers US/EU cards. For MYR, IDR, THB, PHP and SGD cards, Privy routes through its aggregator, which needs our own business verification (KYB) first. That's the gate for switching the flag on.

## 5. Phase 2: pay everything

- **Regional bank QRs.** Splashz now reads DuitNow, QRIS, PromptPay, QR Ph, PayNow and VietQR, and says "coming soon". To pay them, the licensed payments partner must be a participant in each network: it takes the user's USDC/MYRC and pays the QR in local money.
- **Bills and ride-hailing.** Through the same partner's bill-pay rails, or each biller's own QR.
- **"Pay with Splashz" at online shops.** A checkout button (Solana Pay transaction request). Start with small e-commerce sellers who already accept QR, then marketplaces.
- **USD account.** USDC already is one. Add: receive from abroad (a USD virtual account via the partner), send to EU/Central Asia (partner payout rails), and a card.

## 6. The card

- Issued by a **licensed card issuer** (shortlist in `private/`), funded from the user's own wallet at the moment of payment, so Splashz still never holds money.
- Features: freeze/unfreeze (concept built), family cards with limits and spend view (concept built), "top up from Earn when low" (concept).
- Card needs Verify once. Until a real programme exists the Card tab stays "Concept with sample data. Splashz Card isn't available".

## 7. KYC: Verify once

- Sign up: Google, Apple, email or passkey. **No ID.** People see the whole app.
- **No ID needed:** send USDC/MYRC, pay Splashz Menus cafés, add from a wallet or exchange, Earn.
- **Verify once:** bank QRs, the card, bank cash-out. The licensed payments partner runs the check; Splashz keeps no ID copies. Today it's design only (`KYC_ENABLED = false`) and collects nothing.

## 8. Market and exchanges

- Tabs: Coins, Stocks, Stablecoins. Filter: Shariah-compliant (default) or All.
- "Buy on a regulated exchange" opens the exchanges licensed in the user's country (from each regulator's own register, dated). Vietnam has none licensed yet and says so.
- "Buy on Jupiter" stays, and perps link out to Jupiter with a risk warning (Malaysian exchanges don't offer perps).
- Currency picker: MYR, USD, IDR, SGD, PHP, THB.

**Using Hata's API so people buy inside Splashz:** ask Hata first, in writing. Taking orders for an SC-registered exchange inside our app can count as dealing or introducing on its behalf, which may need Hata's approval and possibly the SC's. Until there's an agreement: deep links only. We can build the screens and order logic now against a mock, behind a flag.

## 9. 1M users by end of Q2 2027

Touch 'n Go has about 11M. We don't need to beat it; we need cafés, splits and families to do the inviting. Rough funnel, to be checked against real data monthly:

| Lever | Target by 30 Jun 2027 | Users it brings |
|---|---|---|
| Cafés on Splashz Menus | 3,000 cafés × ~120 unique payers | ~360k |
| Split the table | each active user splits ~2×/month with 2 new people, 15% join | ~250k |
| Campus and community ambassadors (MY, ID) | 100 campuses × 1,500 | ~150k |
| Earn + "earned today" sharing | a shareable "my week in Earn" card (real figures, rate source shown) | ~100k |
| Family cards (after card launch) | parents bring 1–2 children | ~80k |
| Regional QR launch (ID QRIS first) | press + exchange partners' users | ~60k+ |

Month by month: Jan 30k (cafés in KL + hackathon launch), Feb 70k, Mar 150k (Split the table live), Apr 300k (first regional market), May 550k, Jun 1M. That needs about 18k new users a week by May. If cafés onboard slower than 250 a month, the target moves; we track it weekly.

## 10. What's blocking, and who

| Item | Owner | Why |
|---|---|---|
| RM5 mainnet smoke test on every P0 flow | Sebastian / Sky | Build order says P1 waits for it. Not run yet. |
| Privy fiat onramp + aggregator KYB | Sky | Card/Apple Pay top-up for MYR etc. |
| Licensed payments partner contract | Sky | Bank QRs, bank cash-out, virtual accounts, Verify once |
| Card issuer agreement | Sky | Card, family cards |
| Hata written agreement | Sky | In-app buying via API |
| Devnet USDC top-ups (Circle faucet, captcha) | Sky | Keeps devnet demos working; `pnpm devnet:topup` does the SOL |
