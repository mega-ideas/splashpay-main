// Keep the devnet test wallets stocked, so a devnet payment never fails for
// lack of SOL (fees, token accounts) or USDC.
//
//   pnpm devnet:topup                       (addresses from DEVNET_TOPUP_ADDRESSES)
//   pnpm devnet:topup <address> [<address>]
//
// Devnet only: the RPC is hard-coded to api.devnet.solana.com, so this can
// never touch mainnet. It takes PUBLIC addresses only: no keys, nothing signed.
// SOL comes from the devnet airdrop (rate-limited; on a limit it prints the
// web faucet). Devnet USDC can't be airdropped: Circle's faucet has a captcha,
// so this prints the balance and the link for a person to top up.

const RPC = "https://api.devnet.solana.com";
const DEVNET_USDC = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
const LAMPORTS_PER_SOL = 1_000_000_000n;
/** Top SOL up below this (fees and token-account rent need well under 1 SOL). */
const MIN_SOL_LAMPORTS = LAMPORTS_PER_SOL;
/** One airdrop: the devnet faucet allows 1 SOL per request most of the time. */
const AIRDROP_LAMPORTS = LAMPORTS_PER_SOL;
/** Flag USDC below this (base units, 6 decimals): 50 USDC. */
const MIN_USDC = 50_000_000n;

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = (await res.json()) as { result?: T; error?: { message: string } };
  if (body.error) throw new Error(body.error.message);
  return body.result as T;
}

const sol = (lamports: bigint) => `${(Number(lamports) / 1e9).toFixed(3)} SOL`;
const usdc = (units: bigint) => `${(Number(units) / 1e6).toFixed(2)} USDC`;

async function usdcBalance(owner: string): Promise<bigint> {
  const r = await rpc<{ value: { account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } } }[] }>("getTokenAccountsByOwner", [
    owner,
    { mint: DEVNET_USDC },
    { encoding: "jsonParsed" },
  ]);
  return r.value.reduce((sum, a) => sum + BigInt(a.account.data.parsed.info.tokenAmount.amount), 0n);
}

async function topUp(address: string): Promise<boolean> {
  let ok = true;
  const lamports = BigInt((await rpc<{ value: number }>("getBalance", [address])).value);
  if (lamports >= MIN_SOL_LAMPORTS) {
    console.log(`  SOL   ${sol(lamports)}  ok`);
  } else {
    try {
      const sig = await rpc<string>("requestAirdrop", [address, Number(AIRDROP_LAMPORTS)]);
      console.log(`  SOL   ${sol(lamports)}  -> airdropped 1 SOL (${sig.slice(0, 12)}…)`);
    } catch (e) {
      ok = false;
      console.log(`  SOL   ${sol(lamports)}  LOW: airdrop refused (${(e as Error).message}).`);
      console.log(`        Top up by hand: https://faucet.solana.com (Devnet) for ${address}`);
    }
  }
  const units = await usdcBalance(address);
  if (units >= MIN_USDC) {
    console.log(`  USDC  ${usdc(units)}  ok`);
  } else {
    ok = false;
    console.log(`  USDC  ${usdc(units)}  LOW: get devnet USDC at https://faucet.circle.com (Solana Devnet) for ${address}`);
  }
  return ok;
}

async function main() {
  const fromArgs = process.argv.slice(2);
  const fromEnv = (process.env.DEVNET_TOPUP_ADDRESSES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const addresses = [...new Set(fromArgs.length ? fromArgs : fromEnv)];
  if (addresses.length === 0) {
    console.error("No addresses. Pass public devnet addresses, or set DEVNET_TOPUP_ADDRESSES=addr1,addr2 in .env.local.");
    process.exit(1);
  }
  const bad = addresses.filter((a) => !BASE58.test(a));
  if (bad.length) {
    console.error(`Not a Solana address: ${bad.join(", ")}`);
    process.exit(1);
  }
  let allOk = true;
  for (const a of addresses) {
    console.log(a);
    try {
      allOk = (await topUp(a)) && allOk;
    } catch (e) {
      allOk = false;
      console.log(`  couldn't check: ${(e as Error).message}`);
    }
  }
  process.exit(allOk ? 0 : 2);
}

void main();
