# Mainnet runbook

Who: Sebastian, with his own keys. Nothing here asks anyone to paste a key into a chat, an issue or this repo. The app and its scripts never read a keypair: every on-chain admin step comes out of `pnpm mainnet:setup` as an **unsigned** transaction that you check and sign with your own wallet.

Status: **no P0 flow has passed an RM5 mainnet smoke test yet.**

## 0. Before you start

- Decide the **program upgrade authority** wallet. It signs `initialize` and is the program admin until you move admin with `propose_admin` / `accept_admin`.
- Decide the **fee recipient** address. The fee is 0 bps today (`SPLASH_FEE_BPS` in `src/lib/shops.ts`), but `initialize` needs an address you own.
- Generate the **intent signer** offline: 32 random bytes, base64, for `SPLASH_INTENT_SIGNER_SECRET`. It holds no funds and can't move any. Keep it in the Vercel env and your password manager only.
- Have about **3 SOL** in the upgrade authority wallet for the deploy and the program's rent. A ~300 KB program needs about 2.1 SOL. Check with `solana program show` after deploying.

## 1. Build and deploy the program

1. Generate the program keypair **outside** `target/deploy/`. `scripts/anchor.sh` deletes keypairs in that folder after each build.
2. `anchor keys sync` with that keypair, so `declare_id!` in `programs/splash-pay/src/lib.rs` and `Anchor.toml` hold the real program ID. Commit only the public ID.
3. `pnpm program:build`, then `pnpm program:test`.
4. Deploy to mainnet-beta with your upgrade authority.
5. Set `NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID` to the program ID in `.env.local` (to run the checks) and in Vercel.

### The program must be SBPFv3, or mainnet will refuse it

Found on 15 Dec 2026, deploying to devnet. A build that looks fine fails at
simulation with:

```
Detected sbpf_version required by the executable which are not enabled
Program BPFLoaderUpgradeab1e11111111111111111111111 failed: invalid account data for instruction
```

Two feature gates are now live on **both** networks, read straight off the
feature accounts:

| Feature | Pubkey | devnet | mainnet |
|---|---|---|---|
| SBPFv3 enabled | `5cC3foj77CWun58pC51ebHFUWavHWKarWyR5UUik7dnC` | active, slot 461808000 | active, slot 428976000 |
| SIMD-0500, disables deploying v0/v1/v2 | `B8JJXCy5amZyWG9r7EnUYLwzXSXTxG7GZ1qZ1qggo83g` | active, slot 528768000 | active, slot 479952000 |

So v3 is the only version either network accepts. Two things follow:

- **Do not trust `solana feature status`.** The CLI in our pinned image looks up
  a superseded pubkey for SBPFv3 and reports it inactive when it is not. Read
  the accounts above with `getAccountInfo` instead: byte 0 is `1` when
  activated, followed by the slot as a little-endian u64.
- **The pinned image cannot build v3 on its own.** `solanafoundation/anchor:v1.0.2`
  ships platform-tools v1.52, which only emits v0. `scripts/anchor.sh` and
  `scripts/devnet-deploy.sh` now build the binary with platform-tools v1.58 and
  `--arch v3`, cached in the `splashpay-platform-tools` volume, and both refuse
  to continue unless the ELF header reads `Flags: 0x3`.

Check it yourself before deploying:

```
readelf -h target/deploy/splash_pay.so | grep Flags   # expect 0x3
```

A failed deploy leaves a buffer account holding about 1.1 SOL. List them with
`solana program show --buffers --keypair <deployer> --url <cluster>` and close
each with `solana program close <buffer> --keypair <deployer> --url <cluster>`
before retrying, or the rent is stranded.

## 2. Server environment (Vercel → Settings → Environment Variables)

Required for mainnet. Every `NEXT_PUBLIC_*` value is fixed at build time, so redeploy after changing one.

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SOLANA_CLUSTER` | `mainnet-beta` (judge mode is then always off) |
| `NEXT_PUBLIC_APP_URL` | the live URL |
| `NEXT_PUBLIC_PRIVY_APP_ID` | the production Privy app |
| `NEXT_PUBLIC_SPLASH_PAY_PROGRAM_ID` | from step 1 |
| `SPLASH_INTENT_SIGNER_SECRET` | from step 0 |
| `HELIUS_RPC_URL` | mainnet Helius URL (there's no keyless fallback on mainnet) |
| `FALLBACK_RPC_URL` | a second mainnet RPC |
| `DATABASE_URL` | Neon or Supabase **pooled** connection string. A mainnet deploy without it refuses to start. |
| `COINGECKO_API_PLAN`, `COINGECKO_API_KEY` | `pro` once the Analyst key arrives, else `demo` |
| `JUPITER_API_KEY` | the swap endpoint has no keyless fallback |
| `ADMIN_WALLETS`, `ADMIN_HOST` | public admin addresses; `admin.splashz.xyz` |
| `NEXT_PUBLIC_FEES_SPONSORED` | `true` only after section 3 is done, else `false` |
| `SPONSOR_SIM_FEE_PAYER` | with sponsorship on: a public address you own holding ~0.01 SOL |

Optional: `HELIUS_WEBHOOK_SECRET` (deposits are also found by polling), `PRIORITY_FEE_MICROLAMPORTS` (default 20000), `NEXT_PUBLIC_HATA_SIGNUP_URL`, `JUPITER_API_BASE`, `JUPITER_LEND_API_BASE`.

## 3. Privy: fee sponsorship (decided 6 Dec: Privy sponsorship)

In the Privy dashboard, for the production app:

1. Wallets run on **TEE execution**. Sponsorship works only on the TEE stack; the SDK refuses `sponsor: true` otherwise.
2. **Fee sponsorship** → turn on **Sponsor gas fees**, add **Solana mainnet** under supported chains, and allow **transactions from the client**.
3. Add credits and a saved payment method: prepaid accounts need one to sponsor on mainnets.
4. Set a spend cap in the dashboard.

Then set `NEXT_PUBLIC_FEES_SPONSORED=true` and `SPONSOR_SIM_FEE_PAYER`, and redeploy.

What the code does:
- Transactions still name the user as fee payer. The SDK sends them to Privy with `sponsor: true`.
- The server's test run uses `SPONSOR_SIM_FEE_PAYER` as fee payer, so a user with no SOL gets an honest result.
- Token CloseAccount instructions are removed from Jupiter swaps (Privy's rent-refund warning).
- With sponsorship off, the approve sheet says "Under RM 0.01, from your SOL" instead of "Paid by Splash".

**Not verified yet:**
- Whether Privy's sponsorship also pays **rent** for a token account opened in the same transaction. A first café payment in USDC opens the customer's MYRC account (about 0.002 SOL). The smoke test in section 6 answers this.
- **Earn** transactions come pre-built from the Jupiter Lend API, and their test run still uses the user as fee payer. A user with no SOL may see Earn's test run fail even with sponsorship on.

## 4. Database

```powershell
pnpm db:migrate
```

`db:migrate` and `db:seed` read `DATABASE_URL` from `.env.local` or the shell. Add the real café with `pnpm shop:add <file>` (see `scripts/shop.example.json`). Seed the demo shop only if you want it on mainnet.

## 5. On-chain setup

Run `pnpm mainnet:setup check --shop <slug>` first and after every step. Each `tx` command prints a test run result and an unsigned base64 transaction for the address you pass. It expires about a minute later, so sign it straight away or run the command again.

| # | Step | Command | Signer |
|---|---|---|---|
| 1 | `initialize` | `pnpm mainnet:setup tx initialize --admin <UPGRADE_AUTHORITY> --fee-recipient <ADDRESS>` | upgrade authority |
| 2 | Allowlist MYRC (freeze authority acknowledged, max RM 200) | `pnpm mainnet:setup tx register-mint --admin <ADMIN> --symbol MYRC` | program admin |
| 3 | Register the café + ledger page 0 | `pnpm mainnet:setup tx register-shop --admin <ADMIN> --shop <slug> --wallet <SHOP_WALLET>` | program admin (~0.06 SOL rent) |
| 4 | Café's MYRC token account | `pnpm mainnet:setup tx shop-account --payer <ANY_FUNDED_ADDRESS> --wallet <SHOP_WALLET>` (or `spl-token create-account <MYRC_MINT> --owner <SHOP_WALLET>`) | anyone, ~0.002 SOL |
| 5 | Go live | `/admin` → the shop → **Go live**. It refuses until steps 1–4 pass. | admin wallet |

Notes:
- On mainnet the café always settles in MYRC: USDC payments are swapped to MYRC first. So only MYRC needs `register_mint`; USDC is never read by `pay`.
- The shop's on-chain id is its slug as UTF-8, zero-padded to 32 bytes. The script does this.
- Checkout refuses a shop with no MYRC token account ("This shop's wallet can't receive payments yet"). The customer never pays the shop's rent.

## 6. RM5 smoke test (record results in the README)

Run each from a fresh phone sign-in. Write down the Solscan link for each.

| Flow | Pass when |
|---|---|
| Café checkout in USDC | Order shows on the café phone within 5 s; the café's MYRC balance rises by the bill; the receipt links to Solscan |
| Same, from a wallet with **0 SOL** (sponsorship on) | Pays without SOL. If it fails on rent, note it and keep `NEXT_PUBLIC_FEES_SPONSORED=false` |
| Café checkout in MYRC | Same as above, no swap |
| Send RM5 to @handle | Receipt on both sides |
| Cash out RM5 to my Hata | Status "Sent to Hata" with Solscan; arrives in Hata |
| Earn: deposit RM5 USDC, then withdraw | Position shows, then returns |
| Add money | A deposit from another wallet shows "Checking", then clears |
| Security | Export key opens Privy's window; a second sign-in method links |

## Limits that apply on mainnet

- RM 200 per order, plus RM 200 a day per wallet (café payments, sends, cash-outs, Earn deposits). The café checkout counts toward the daily limit.
- Creating an order needs the paying wallet's signature (`x-wallet-proof`) and is rate limited per wallet. `/api/rpc` is same-origin only and rate limited per visitor. These per-instance limits slow scripts down; they aren't a global quota.
- Swaps stay under RM 100 (thin MYRC liquidity). If a Jupiter route is too wide for one transaction, checkout retries with narrower routes, then asks the customer to pay in MYRC.
