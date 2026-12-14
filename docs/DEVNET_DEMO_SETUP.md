# Devnet demo setup

Who: Sebastian, with his own keys. Nothing here asks anyone to paste a key into a chat, an issue or this repo. Every on-chain step comes out of `pnpm mainnet:setup` as an **unsigned** transaction you check and sign in your own wallet. The script reads no keypair, signs nothing and sends nothing.

Why: the hackathon demo needs a customer to scan a table QR and actually pay.

**Done on 15 Dec 2026.** The program is deployed to devnet and set up, so the
chain leg works. Kept here because it is the devnet counterpart to the mainnet
runbook, and because the deploy hit two things worth knowing before anyone
repeats it on mainnet:

- Solana now refuses to deploy anything older than SBPFv3, and the pinned Anchor
  image builds v0. See the SBPFv3 section of
  [MAINNET_RUNBOOK.md](MAINNET_RUNBOOK.md#1-build-and-deploy-the-program).
- The deploy also needs a CLI that can read a v3 ELF. The image's solana 3.1.10
  refuses the file locally, before anything reaches the network.

| | |
|---|---|
| Program | `AptZmeXqyaNeLEcLrBqer7nU8kRob6zYNvFsuGM8DPA7` |
| Deploy signature | `yoU6Wfo6mtRWzAn9yNqBVbzqXUAKLvGDpuDyiwmXhpcbthsJjmsutSBHzF6j1cwVNGz6hKu46a6euLBfFo3EeeJ` |
| Admin and upgrade authority | `Ga3LScin1aH5MoRz9rEb8BDag1U8MunuNvHNHq1ZQoXS` |
| Demo shop settlement wallet | `8S4Dm4xcu7TEuw4mRuETWEcZwGy8nrjXGsciFoUj2UCC` |

`pnpm mainnet:setup check --shop kopi-corner` passes every line: config
account, intent signer matching on-chain, not paused, USDC allowlisted with a
cap covering the RM 200 order limit, shop registered, ledger page 0 open, shop
USDC account present. It still exits 2, because the only line it fails is
"Cluster: devnet" - that check exists to stop anyone treating a devnet run as
a mainnet sign-off.

This is the devnet counterpart to [MAINNET_RUNBOOK.md](MAINNET_RUNBOOK.md). Same steps, smaller stakes, no real money. Read the runbook for mainnet; read this to get the demo moving.

Status, 14 Dec 2026 21:00: **everything but the deploy is done; the deploy is one command, waiting only on devnet SOL.** See section 0.

## 0. The short version (14 Dec, 21:00)

Everything except the deploy is done. It is one command, and it resumes
from where it stopped, so a half-finished run costs nothing.

**It is waiting on devnet SOL and nothing else.** Both faucets are out: the
RPC one rate-limits by IP and refused 15 requests in a row, and the web one
allows a couple of claims then an 8-hour wait. Sky's window reopens about
02:00 on 15 Dec.

When it does, in order:

1. **Fund the deployer.** https://faucet.solana.com, pick devnet, paste:

   ```
   Ga3LScin1aH5MoRz9rEb8BDag1U8MunuNvHNHq1ZQoXS
   ```

   Ask for **5 SOL**. The deploy needs 2.31 at its peak and about 1.11 of
   that comes back, but ask for 5 so a second trip is never needed.

2. **Deploy.** `pnpm devnet:deploy` - keys, build, deploy, env, and all
   four setup transactions. Steps that are already done are skipped.

3. **Rebuild.** `NEXT_PUBLIC_*` is baked in at build time, so a restart
   alone will not pick up the new program ID:

   ```
   pnpm build && pnpm start
   ```

4. **New tunnel.** The payment QR must be absolute HTTPS (section 5), and a
   quick tunnel gets a new hostname every start, so the old link and
   anything in `design/demo-qr/` are dead:

   ```
   cloudflared tunnel --url http://localhost:3000
   ```

   On this machine cloudflared is not on PATH; it is at
   `C:\Program Files (x86)\cloudflared\cloudflared.exe`.

5. **Devnet USDC for the paying wallet.** https://faucet.circle.com, pick
   Solana Devnet. Captcha, so by hand.

Why 2.31 SOL and not a few cents of gas: this is not gas. Paying a bill
costs a fraction of a cent and Privy sponsors it. This is the one-off rent
deposit Solana charges to keep a 429 KB program on-chain, and a deploy
holds a temporary buffer and the program account at the same time, so the
peak is both at once. It is refundable if the program is ever closed.

## What already works

Checked on this machine today, not assumed:

- **Kopi Corner is live** in the local database, settlement wallet `8S4Dm4xcu7TEuw4mRuETWEcZwGy8nrjXGsciFoUj2UCC`. The table QR opens the menu and the "isn't taking payments" banner is gone.
- **Pricing works end to end.** `POST /api/orders/quote` for a RM 5.50 bill returns `ok`, priced at **1.317956 devnet USDC** from a live CoinGecko rate, not stale.
- **No swap is in the path.** On devnet the settlement token is USDC and the pay token is USDC, so Jupiter isn't called. `settlementToken()` in `src/lib/solana/tokens.ts`. MYRC correctly reports "Not on devnet".
- `ADMIN_WALLETS` holds two addresses, so Sky can approve shops at `http://localhost:3000/admin`. Admin 404s on any non-local host in a production build, by design (`src/proxy.ts`).
- `FALLBACK_RPC_URL` is set to the public devnet endpoint so the setup script can read the chain. Replace it with a Helius devnet URL if the public one rate-limits you.
- **Every command in section 3 runs.** Walked on 14 Dec with the placeholder program ID: `register-mint`, `register-shop` and `shop-account` each printed a real unsigned transaction, and `initialize` stopped on the missing intent signer with the message it should. Only the deploy itself is untried, because it needs your key.
- **A bill can be paid two ways** (commit `5bbc438`): on the customer's own phone, or by a payment QR any wallet can scan. Both settle through the same program, the same intent and the same ledger bit. Section 5 has the one thing the QR needs that the rest doesn't.

## What blocks payment

Nothing now; kept for diagnosis. When `NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID` is empty, `programId()` in `src/server/orders.ts` throws before a transaction is built, and `checkShopWallet` reports:

```
shopWallet: { ok: false, detail: "Payments aren't switched on here yet" }
```

The setup script says the same thing when you run the check:

```
Set NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID (after `anchor keys sync` and deploy).
```

## Before you start

- A **devnet** wallet with a few SOL for the deploy and rent. `solana airdrop` or the faucet.
- Decide the **upgrade authority**. It signs `initialize` and is the program admin until `propose_admin` / `accept_admin` moves it.
- Decide the **fee recipient**. The fee is 0 bps (`SPLASH_FEE_BPS` in `src/lib/shops.ts`), but `initialize` still needs an address you own.
- Generate the **intent signer** offline: 32 random bytes, base64, for `SPLASH_INTENT_SIGNER_SECRET`. It holds no funds and can't move any — a customer still signs and pays. Keep it in your password manager and the server env only.

## 1. Build and deploy

1. Generate the program keypair **outside** `target/deploy/`. `scripts/anchor.sh` deletes keypairs in that folder after every build, on purpose.
2. `anchor keys sync` with that keypair, so `declare_id!` in `programs/splash-pay/src/lib.rs` and `Anchor.toml` carry the real program ID. `Anchor.toml` currently holds the placeholder `SPLASHpay1111111111111111111111111111111111`, which has no known private key. Commit only the public ID.
3. `pnpm program:build`, then `pnpm program:test`. Both run in `solanafoundation/anchor:v1.0.2` under Docker, so no local Solana toolchain is needed.
4. Deploy to devnet with the upgrade authority.

## 2. Environment

In `.env.local` on the demo machine, and in Vercel if the demo is hosted:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID` | the program ID from step 1 |
| `SPLASH_INTENT_SIGNER_SECRET` | 32 bytes, base64, from above |
| `NEXT_PUBLIC_SOLANA_CLUSTER` | `devnet` (already set) |
| `FALLBACK_RPC_URL` | already set to the public devnet RPC; a Helius devnet URL is better |

`NEXT_PUBLIC_*` values are fixed at build time. Rebuild and restart after changing one, or the old value stays baked in.

## 3. On-chain setup

Each command prints an unsigned transaction. Review it, sign it in your own wallet, send it. Run the check between steps.

```
pnpm mainnet:setup check --shop kopi-corner
```

The script reads `NEXT_PUBLIC_SOLANA_CLUSTER` and works on devnet; it only warns that the cluster isn't mainnet.

Two things worth knowing before you start pasting addresses:

- **A shell value beats `.env.local`.** `NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID=<id> pnpm mainnet:setup check` works, so you can try the whole sequence before you commit anything to a file.
- **Each `tx` is simulated and the result printed** as `Test run:`. `FAILED "InvalidAccountForFee"` just means the address you named as payer holds no devnet SOL — fund it and re-run. The transaction also carries a blockhash that dies in about 60–90 seconds, so sign it when you print it, not later.

**initialize** — once, by the upgrade authority. Needs `SPLASH_INTENT_SIGNER_SECRET` set, so the matching public key goes on-chain. The secret itself is never printed.

```
pnpm mainnet:setup tx initialize --admin <UPGRADE_AUTHORITY> --fee-recipient <ADDRESS>
```

**register_mint** — allowlist devnet USDC. On devnet the settlement token is USDC, so pass `--symbol USDC`, not MYRC.

```
pnpm mainnet:setup tx register-mint --admin <ADMIN> --symbol USDC
```

The devnet USDC mint `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` is a classic SPL Token mint, 6 decimals, and **has a freeze authority** (`CJtyoKSLrktozQzjERTiK3btQtiTK3nN4QrqGHLidyCT`, checked 14 Dec). The script already sends the `FREEZE_AUTHORITY` acknowledgement, so this needs no extra flag.

**register_shop** — for the demo shop. This one transaction also opens ledger page 0.

```
pnpm mainnet:setup tx register-shop --admin <ADMIN> --shop kopi-corner \
  --wallet 8S4Dm4xcu7TEuw4mRuETWEcZwGy8nrjXGsciFoUj2UCC --demo true
```

**shop-account** — the shop wallet needs a USDC token account before it can be paid. About 0.002 SOL rent, from whichever funded address you name as payer.

```
pnpm mainnet:setup tx shop-account --payer <ANY_FUNDED_ADDRESS> \
  --wallet 8S4Dm4xcu7TEuw4mRuETWEcZwGy8nrjXGsciFoUj2UCC
```

## 4. Hand back

Run `pnpm mainnet:setup check --shop kopi-corner` once more. Every line should pass except the cluster warning.

After that, Sky needs no CLI:

- shops created through `/business` are approved at `/admin` on localhost;
- taking one **live** builds its `register_shop` transaction server-side, which the admin signs in their own wallet (`/api/admin/shops/[id]/onchain`). The server signs nothing.

The payer wallet also needs devnet SOL and devnet USDC: `pnpm devnet:topup`, with `DEVNET_TOPUP_ADDRESSES` set. The USDC faucet needs a captcha, so that part is by hand.

## 5. The payment QR needs HTTPS

The QR is a Solana Pay transaction request, and the spec says a wallet must reject a link that isn't an absolute **HTTPS** URL. So the QR works from the Cloudflare tunnel or a real domain, and not from `http://localhost`. The on-phone button is unaffected.

Two consequences for the demo:

- Start the tunnel **before** showing a payment QR, and let the app build the code from the tunnel's own hostname. The code carries whatever host the page was served from.
- Cloudflare quick tunnels get a **new hostname every start**, so a QR made under an old tunnel is dead. Printed table cards have the same problem: `design/demo-qr/` holds one made for a tunnel that no longer exists, so regenerate it against the live hostname on the day.

A wallet scanning the code calls `GET /api/pay/<orderId>` for the name and icon, then `POST` with its own account to get the transaction. The server signs the intent, never the transaction; the scanning wallet pays from its own balance.

## What this does not cover

Mainnet. None of this counts toward the RM5 mainnet smoke test, which no P0 flow has passed. Devnet proves the plumbing; it proves nothing about real money.
