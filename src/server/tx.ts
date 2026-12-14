import "server-only";
import {
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  compressTransactionMessageUsingAddressLookupTables,
  createTransactionMessage,
  decompileTransactionMessage,
  getAddressDecoder,
  getBase64EncodedWireTransaction,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Base64EncodedWireTransaction,
  type Instruction,
} from "@solana/kit";
import { getSetComputeUnitPriceInstruction } from "@solana-program/compute-budget";
import { withRpc } from "@/server/solana";
import { serverEnv } from "@/server/env";
import { publicConfig } from "@/lib/config";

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
  // What Solana says when the fee payer holds no lamports at all. Without
  // this the commonest first-payment failure fell through to the generic
  // line and told the person nothing they could act on.
  if (/no record of a prior credit/i.test(text) || logs.some((l) => /no record of a prior credit/i.test(l))) {
    return "Your wallet needs a little SOL for the network fee";
  }
  if (text.includes("AccountNotFound")) return "Your wallet has no SOL or tokens yet";
  if (custom) return `Program error ${custom[1]}`;
  // No logs at all means the transaction never started: the runtime turned it
  // away before the first instruction. Say that much rather than "failed",
  // which reads as though the payment itself was refused.
  if (logs.length === 0) return "The test run couldn't start";
  return "The test run failed";
}

export interface SimulateOptions {
  /** Token accounts whose post-simulation state we want back (for amount checks). */
  watch?: string[];
}

export interface SimulationWithAccounts extends Simulation {
  /** Raw base64 data of each watched account after the simulated run (null = closed/missing). */
  accounts: Array<string | null>;
  /** Lamports of each watched account after the simulated run (null = closed/missing). */
  lamports: Array<bigint | null>;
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
  const raw = (sim.value as unknown as { accounts?: Array<{ data: [string, string]; lamports?: bigint | number } | null> | null }).accounts ?? [];
  const accounts = raw.map((a) => (a ? a.data[0] : null));
  const lamports = raw.map((a) => (a && a.lamports !== undefined ? BigInt(a.lamports) : null));
  return {
    ok: sim.value.err === null,
    error: sim.value.err === null ? null : describeError(sim.value.err, logs),
    unitsConsumed: sim.value.unitsConsumed === undefined ? null : Number(sim.value.unitsConsumed),
    logs: logs.slice(-30),
    accounts,
    lamports,
  };
}

/**
 * Test-run a transaction someone else built (Jupiter Lend) as the user's own
 * would be: with sponsored fees, swap in the test-run fee payer, since the
 * user may hold no SOL. Everything else stays as built.
 */
export async function simulateWireAs(wire: Base64EncodedWireTransaction, user: Address, watch: string[] = []): Promise<SimulationWithAccounts> {
  const simPayer = simulationFeePayer(user);
  if (simPayer === user) return simulateWire(wire, { watch });
  const tx = getTransactionDecoder().decode(Buffer.from(wire, "base64"));
  const compiled = getCompiledTransactionMessageDecoder().decode(tx.messageBytes);
  const lookups = "addressTableLookups" in compiled ? (compiled.addressTableLookups ?? []).map((l) => l.lookupTableAddress) : [];
  const alts = await loadLookupTables(lookups);
  const message = setTransactionMessageFeePayer(simPayer, decompileTransactionMessage(compiled, { addressesByLookupTableAddress: alts }));
  type V0 = Parameters<typeof compressTransactionMessageUsingAddressLookupTables>[0];
  type Compilable = Parameters<typeof compileTransaction>[0];
  const out = compiled.version === 0 && Object.keys(alts).length ? compressTransactionMessageUsingAddressLookupTables(message as V0, alts) : message;
  return simulateWire(getBase64EncodedWireTransaction(compileTransaction(out as Compilable)), { watch });
}

/** Solana's hard limit for one serialized transaction. */
export const MAX_TX_BYTES = 1232;

/**
 * Room kept free when fees are sponsored: the sponsor may become the fee payer,
 * which adds one account key (32 bytes) and one signature (64 bytes).
 */
export const SPONSOR_HEADROOM_BYTES = 96;

/** The size a built transaction must stay under. */
export function txSizeLimit(sponsored = publicConfig.feesSponsored): number {
  return sponsored ? MAX_TX_BYTES - SPONSOR_HEADROOM_BYTES : MAX_TX_BYTES;
}

/** The transaction doesn't fit in one packet (too many accounts or instructions). */
export class TxTooLargeError extends Error {
  constructor(readonly bytes: number, readonly limit = MAX_TX_BYTES) {
    super(`Transaction is ${bytes} bytes; the limit is ${limit}.`);
  }
}

const COMPUTE_BUDGET = "ComputeBudget111111111111111111111111111111";
const DEFAULT_PRIORITY_MICROLAMPORTS = 20_000n;

/** Decoded size of a base64 wire transaction. */
export function wireBytes(wire: string): number {
  const pad = wire.endsWith("==") ? 2 : wire.endsWith("=") ? 1 : 0;
  return (wire.length * 3) / 4 - pad;
}

/**
 * On mainnet, add a compute-unit price so the transaction lands when the
 * network is busy, unless the instructions already set one (Jupiter or the
 * Lend API may). Devnet stays as it was.
 */
export function withPriorityFee(instructions: Instruction[], cluster = publicConfig.cluster, micro?: bigint): Instruction[] {
  if (cluster !== "mainnet-beta") return instructions;
  const hasPrice = instructions.some((ix) => ix.programAddress === COMPUTE_BUDGET && ix.data?.[0] === 3);
  if (hasPrice) return instructions;
  const price = micro ?? priorityFeeMicroLamports();
  return [getSetComputeUnitPriceInstruction({ microLamports: price }), ...instructions];
}

/** The compute-unit price withPriorityFee adds on mainnet (env, else the default). */
export function priorityFeeMicroLamports(): bigint {
  const env = serverEnv().PRIORITY_FEE_MICROLAMPORTS;
  return env ? BigInt(env) : DEFAULT_PRIORITY_MICROLAMPORTS;
}

/**
 * The fee payer for the server's test run. With sponsored fees the user may
 * hold no SOL, so the test run borrows a funded public address as fee payer
 * (signatures aren't checked in a test run). The transaction the user signs
 * still names the user; Privy's sponsorship pays its fee.
 */
export function simulationFeePayer(user: Address): Address {
  const sim = serverEnv().SPONSOR_SIM_FEE_PAYER;
  return publicConfig.feesSponsored && sim ? address(sim) : user;
}

type BuildInput = {
  payer: Address;
  instructions: Instruction[];
  lookupTables?: string[];
  /**
   * The user pays this transaction's fee from their own SOL (signed with
   * sponsorship off), so the test run uses the user as fee payer and the
   * full size limit applies. Stake SOL uses this.
   */
  selfFunded?: boolean;
};

/** Compile a v0 transaction for `payer`, compressed with lookup tables (not simulated). */
async function compile(input: BuildInput) {
  const instructions = withPriorityFee(input.instructions);
  const [alts, latest] = await Promise.all([
    loadLookupTables(input.lookupTables ?? []),
    withRpc((rpc) => rpc.getLatestBlockhash({ commitment: "confirmed" }).send()),
  ]);
  const make = (feePayer: Address) => {
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayer(feePayer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latest.value, m),
      (m) => appendTransactionMessageInstructions(instructions, m),
    );
    const compressed = Object.keys(alts).length ? compressTransactionMessageUsingAddressLookupTables(message, alts) : message;
    return getBase64EncodedWireTransaction(compileTransaction(compressed));
  };
  const wire = make(input.payer);
  const bytes = wireBytes(wire);
  const limit = txSizeLimit(input.selfFunded ? false : publicConfig.feesSponsored);
  if (bytes > limit) throw new TxTooLargeError(bytes, limit);
  const simPayer = input.selfFunded ? input.payer : simulationFeePayer(input.payer);
  const simWire = simPayer === input.payer ? wire : make(simPayer);
  return { wire, simWire, lastValidBlockHeight: latest.value.lastValidBlockHeight.toString() };
}

/** Compile a v0 transaction for `payer`, compress with lookup tables, simulate. */
export async function buildAndSimulate(input: BuildInput): Promise<BuiltTransaction> {
  const { wire, simWire, lastValidBlockHeight } = await compile(input);
  const { accounts: _accounts, lamports: _lamports, ...simulation } = await simulateWire(simWire);
  void _accounts;
  void _lamports;
  return { wire, simulation, lastValidBlockHeight };
}

/** Like buildAndSimulate, and also returns the simulated state of `watch` accounts (for amount checks). */
export async function buildSimulateWatching(
  input: BuildInput,
  watch: string[],
): Promise<{ built: BuiltTransaction; accounts: Array<string | null>; lamports: Array<bigint | null> }> {
  const { wire, simWire, lastValidBlockHeight } = await compile(input);
  const { accounts, lamports, ...simulation } = await simulateWire(simWire, { watch });
  return { built: { wire, simulation, lastValidBlockHeight }, accounts, lamports };
}

/** Amount field of a classic SPL token account (bytes 64..72, u64 LE). */
export function tokenAccountAmount(dataB64: string | null): bigint | null {
  if (!dataB64) return null;
  const b = Buffer.from(dataB64, "base64");
  if (b.length < 72) return null;
  return b.readBigUInt64LE(64);
}
