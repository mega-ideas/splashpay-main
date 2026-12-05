import "server-only";
import {
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  compressTransactionMessageUsingAddressLookupTables,
  createTransactionMessage,
  getAddressDecoder,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Base64EncodedWireTransaction,
  type Instruction,
} from "@solana/kit";
import { withRpc } from "@/server/solana";

// Every money movement is built here, on the server, and simulated before the
// approve sheet shows (like a Solana Pay transaction request). The browser
// only signs: it never assembles instructions itself.

export interface Simulation {
  ok: boolean;
  error: string | null;
  unitsConsumed: number | null;
  logs: string[];
}

export interface BuiltTransaction {
  wire: Base64EncodedWireTransaction;
  simulation: Simulation;
  lastValidBlockHeight: string;
}

export async function loadLookupTables(addresses: string[]): Promise<Record<Address, Address[]>> {
  if (addresses.length === 0) return {};
  const res = await withRpc((rpc) =>
    rpc.getMultipleAccounts(addresses.map((a) => address(a)), { encoding: "base64" }).send(),
  );
  const dec = getAddressDecoder();
  const out: Record<Address, Address[]> = {};
  res.value.forEach((acct, i) => {
    if (!acct) return;
    const data = Buffer.from(acct.data[0], "base64");
    // Address lookup table: 56-byte header, then 32-byte addresses.
    const list: Address[] = [];
    for (let o = 56; o + 32 <= data.length; o += 32) list.push(dec.decode(data.subarray(o, o + 32)));
    out[address(addresses[i]!)] = list;
  });
  return out;
}

/** JSON for RPC errors, which carry bigints (e.g. Custom program error codes). */
function errText(err: unknown): string {
  return JSON.stringify(err ?? "", (_, v) => (typeof v === "bigint" ? Number(v) : v));
}

export function describeError(err: unknown, logs: readonly string[]): string {
  const text = errText(err);
  const custom = text.match(/"Custom":(\d+)/);
  const anchorMsg = logs.find((l) => l.includes("Error Message:"));
  if (anchorMsg) return anchorMsg.replace(/^.*Error Message:\s*/, "").replace(/\.$/, "");
  if (logs.some((l) => /insufficient (funds|lamports)/i.test(l))) return "Not enough money in your wallet";
  // The token program can't read the sender's token account: it doesn't exist yet.
  if (logs.some((l) => /^Program Tokenkeg\S+ failed: invalid account data/.test(l))) return "You don't have this token in your wallet yet";
  if (text.includes("InsufficientFundsForRent")) return "Your wallet needs a little SOL for the account rent";
  if (text.includes("AccountNotFound")) return "Your wallet has no SOL or tokens yet";
  if (custom) return `Program error ${custom[1]}`;
  return "The test run failed";
}

export interface SimulateOptions {
  /** Token accounts whose post-simulation state we want back (for amount checks). */
  watch?: string[];
}

export interface SimulationWithAccounts extends Simulation {
  /** Raw base64 data of each watched account after the simulated run (null = closed/missing). */
  accounts: Array<string | null>;
}

export async function simulateWire(wire: Base64EncodedWireTransaction, opts: SimulateOptions = {}): Promise<SimulationWithAccounts> {
  const watch = opts.watch ?? [];
  const sim = await withRpc((rpc) =>
    rpc
      .simulateTransaction(wire, {
        encoding: "base64",
        sigVerify: false,
        replaceRecentBlockhash: false,
        commitment: "confirmed",
        ...(watch.length ? { accounts: { addresses: watch.map((a) => address(a)), encoding: "base64" as const } } : {}),
      })
      .send(),
  );
  const logs = sim.value.logs ?? [];
  const raw = (sim.value as unknown as { accounts?: Array<{ data: [string, string] } | null> | null }).accounts ?? [];
  const accounts = raw.map((a) => (a ? a.data[0] : null));
  return {
    ok: sim.value.err === null,
    error: sim.value.err === null ? null : describeError(sim.value.err, logs),
    unitsConsumed: sim.value.unitsConsumed === undefined ? null : Number(sim.value.unitsConsumed),
    logs: logs.slice(-30),
    accounts,
  };
}

/** Compile a v0 transaction for `payer`, compressed with lookup tables (not simulated). */
async function compile(input: { payer: Address; instructions: Instruction[]; lookupTables?: string[] }) {
  const [alts, latest] = await Promise.all([
    loadLookupTables(input.lookupTables ?? []),
    withRpc((rpc) => rpc.getLatestBlockhash({ commitment: "confirmed" }).send()),
  ]);
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(input.payer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(latest.value, m),
    (m) => appendTransactionMessageInstructions(input.instructions, m),
  );
  const compressed = Object.keys(alts).length ? compressTransactionMessageUsingAddressLookupTables(message, alts) : message;
  return { wire: getBase64EncodedWireTransaction(compileTransaction(compressed)), lastValidBlockHeight: latest.value.lastValidBlockHeight.toString() };
}

/** Compile a v0 transaction for `payer`, compress with lookup tables, simulate. */
export async function buildAndSimulate(input: {
  payer: Address;
  instructions: Instruction[];
  lookupTables?: string[];
}): Promise<BuiltTransaction> {
  const { wire, lastValidBlockHeight } = await compile(input);
  const { accounts: _accounts, ...simulation } = await simulateWire(wire);
  void _accounts;
  return { wire, simulation, lastValidBlockHeight };
}

/** Like buildAndSimulate, and also returns the simulated state of `watch` accounts (for amount checks). */
export async function buildSimulateWatching(
  input: { payer: Address; instructions: Instruction[]; lookupTables?: string[] },
  watch: string[],
): Promise<{ built: BuiltTransaction; accounts: Array<string | null> }> {
  const { wire, lastValidBlockHeight } = await compile(input);
  const { accounts, ...simulation } = await simulateWire(wire, { watch });
  return { built: { wire, simulation, lastValidBlockHeight }, accounts };
}

/** Amount field of a classic SPL token account (bytes 64..72, u64 LE). */
export function tokenAccountAmount(dataB64: string | null): bigint | null {
  if (!dataB64) return null;
  const b = Buffer.from(dataB64, "base64");
  if (b.length < 72) return null;
  return b.readBigUInt64LE(64);
}
