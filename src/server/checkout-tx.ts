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
import { getSetComputeUnitLimitInstruction } from "@solana-program/compute-budget";
import { getAddMemoInstruction } from "@solana-program/memo";
import { withRpc } from "@/server/solana";

// Builds the customer's transaction on the server (like a Solana Pay
// transaction request) so the browser gets one exact, simulated transaction:
//   compute budget · [Jupiter setup · swap · cleanup] · ed25519(intent) · pay · memo
// The ed25519 instruction must sit directly before `pay`; the program checks.

export interface BuiltTransaction {
  wire: Base64EncodedWireTransaction;
  simulation: { ok: boolean; error: string | null; unitsConsumed: number | null; logs: string[] };
  lastValidBlockHeight: string;
}

async function loadLookupTables(addresses: string[]): Promise<Record<Address, Address[]>> {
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

function describeError(err: unknown, logs: readonly string[]): string {
  const custom = JSON.stringify(err ?? "").match(/"Custom":(\d+)/);
  const anchorMsg = logs.find((l) => l.includes("Error Message:"));
  if (anchorMsg) return anchorMsg.replace(/^.*Error Message:\s*/, "").replace(/\.$/, "");
  if (logs.some((l) => /insufficient (funds|lamports)/i.test(l))) return "Not enough money in your wallet";
  if (custom) return `Program error ${custom[1]}`;
  return "The test run failed";
}

export async function buildCheckoutTransaction(input: {
  payer: Address;
  swapInstructions: Instruction[];
  lookupTables: string[];
  ed25519: Instruction;
  pay: Instruction;
  memo: string;
}): Promise<BuiltTransaction> {
  const [alts, latest] = await Promise.all([
    loadLookupTables(input.lookupTables),
    withRpc((rpc) => rpc.getLatestBlockhash({ commitment: "confirmed" }).send()),
  ]);

  const instructions: Instruction[] = [
    getSetComputeUnitLimitInstruction({ units: input.swapInstructions.length ? 400_000 : 80_000 }),
    ...input.swapInstructions,
    input.ed25519,
    input.pay,
    getAddMemoInstruction({ memo: input.memo }),
  ];

  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(input.payer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(latest.value, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );
  const compressed = Object.keys(alts).length
    ? compressTransactionMessageUsingAddressLookupTables(message, alts)
    : message;
  const tx = compileTransaction(compressed);
  const wire = getBase64EncodedWireTransaction(tx);

  // Simulate before the sheet shows. "Test run passed" appears only if this ran.
  const sim = await withRpc((rpc) =>
    rpc
      .simulateTransaction(wire, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: false, commitment: "confirmed" })
      .send(),
  );
  const logs = sim.value.logs ?? [];
  return {
    wire,
    simulation: {
      ok: sim.value.err === null,
      error: sim.value.err === null ? null : describeError(sim.value.err, logs),
      unitsConsumed: sim.value.unitsConsumed === undefined ? null : Number(sim.value.unitsConsumed),
      logs: logs.slice(-30),
    },
    lastValidBlockHeight: latest.value.lastValidBlockHeight.toString(),
  };
}
