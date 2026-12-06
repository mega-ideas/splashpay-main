# Allowance design (draft, after mainnet)

Status: proposal, 6 Dec 2026. Nothing here is built. This needs Sky's go-ahead (it adds screens and a table) and Sebastian's review (it changes `splash_pay`). It doesn't start before every P0 flow passes the RM5 mainnet smoke test.

## What it is

A customer lets one shop take up to a set amount of their USDC, within limits they choose, without approving each payment. Example: "Kopi Corner can take up to RM 30 a day, at most RM 15 at a time, until 31 Jan." The customer taps once at the counter and the coffee is paid.

The money stays in the customer's own wallet until a payment happens, and then it goes straight to the shop's own wallet. Splashz never holds it. The customer can cancel at any time with one tap, and that takes effect on Solana straight away.

## How it works on Solana

There are two layers. Each one would stop a bad payment even if the other failed.

1. **Token program delegate (built into Solana).** The customer signs one SPL Token `approve`. It lets a `splash_pay` program address (a PDA with no private key) move up to a **total budget** from their USDC account. The token program enforces that total itself, so even a bug in our program can't take more than the customer approved. `revoke` ends it.
2. **Allowance rules (new, in `splash_pay`).** An `Allowance` account, PDA `["allowance", owner, shop, mint]`, stores:
   - `per_payment_max`, `per_day_max` (USDC base units; the day runs midnight to midnight MYT);
   - `spent_today`, `day_index`, `expires_at`;
   - `total_budget` (matches the approve), `paused`.

   The program checks every rule before it moves anything.

A token account has only one delegate, and one approved amount. If a customer has allowances at two shops for the same token, the approve covers the sum of what's left on both. Opening, closing or changing one re-approves the new sum in the same transaction. Closing the last one revokes the delegate.

### New instructions

| Instruction | Who signs | What it does |
|---|---|---|
| `open_allowance` | customer | Creates the Allowance and, in the same transaction, `approve`s the PDA for `total_budget` |
| `charge_allowance` | **shop owner wallet** + server intent | Pays one order from the customer's account to the shop's own token account |
| `update_allowance` | customer | Lowers limits, pauses, extends the expiry |
| `close_allowance` | customer | Closes the account, refunds its rent and `revoke`s the delegate |

`charge_allowance` repeats every check `pay` makes today, plus the allowance checks:

- **from `pay`:** not paused; shop live; mint allowlisted; intent signed by the intent signer and not expired; amount within the mint cap; exactly once through the shop's order ledger; shop received exactly the amount; top-level call only.
- **allowance checks:**
  - `intent.payer` is the allowance owner;
  - `intent.shop` is the allowance's shop;
  - the shop's `settlement_wallet` signed;
  - within the per-payment and per-day limits;
  - not expired or paused.

A charge needs **two keys from two parties**: the server's intent signer and the shop owner's own wallet. A leaked server key alone can't charge anyone, and a shop can't charge an order the server didn't create. Even both together can only take up to that customer's limits at that one shop, and only into that shop's registered wallet.

## In the app

- **Where it lives:** on the shop page ("Set up an allowance at Kopi Corner") and in Me → Allowances (list, pause, cancel). Not on the Card tab: Card is a concept with sample data (D51), and an allowance moves real money.
- **Setup sheet:** RM amounts with the USDC equivalent beside them. It says plainly that limits are in USDC, so the RM value moves with the rate. The customer approves it once in their Privy wallet.
- **Paying:** the shop's orders screen shows "Charge allowance" for that customer's order. The customer gets a receipt in Activity, as they do today.
- **Cancel:** one tap closes the allowance and revokes the delegate.

**Copy:**
- "Splashz never holds your money"
- "Cancel any time"
- the limits, in both RM and USDC.

Never "credit", "loan" or "pay later": nothing is lent.

## What it needs

- **Program:** about 4 instructions, the `Allowance` account, and tests for every rule (limits, day rollover at MYT midnight, expiry, revoke, wrong shop, wrong signer, double charge).
- **Review:** a second review of the program before deploy. Sebastian deploys.
- **Server:**
  - an `allowances` table mirroring the chain, for the screens only (the chain is the source of truth);
  - charge build and record routes;
  - the charge counts toward the daily cap (`spend_holds`).
- **New screens** (not in the spec yet): the setup sheet, Me → Allowances, and the shop's charge button.

## Open questions

1. **Shops:** one shop per allowance (proposed) or a few?
2. **Who pays the transaction fee for a charge:** sponsored, or the shop?
3. **Legal review:** does a shop-charged allowance count as a payment instrument under Malaysian rules? Ask counsel before launch.
4. **Wallet support:** the Privy embedded wallet may be the only delegate on the account. If the customer approves another app in an outside wallet, our delegate is replaced and charges fail safely. The app should say so.
5. **Zeke within an allowance:** later, and only with the same two-key rule. Never a server key alone.
