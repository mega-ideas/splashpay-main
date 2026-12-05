import "server-only";
import type { Address, Instruction } from "@solana/kit";
import { getSetComputeUnitLimitInstruction } from "@solana-program/compute-budget";
import { getAddMemoInstruction } from "@solana-program/memo";
import { buildAndSimulate, type BuiltTransaction } from "@/server/tx";

// The customer's café transaction:
//   compute budget · [Jupiter setup · swap · cleanup] · ed25519(intent) · pay · memo
// The ed25519 instruction must sit directly before `pay`; the program checks.

export type { BuiltTransaction };

export async function buildCheckoutTransaction(input: {
  payer: Address;
  swapInstructions: Instruction[];
  lookupTables: string[];
  ed25519: Instruction;
  pay: Instruction;
  memo: string;
}): Promise<BuiltTransaction> {
  return buildAndSimulate({
    payer: input.payer,
    lookupTables: input.lookupTables,
    instructions: [
      getSetComputeUnitLimitInstruction({ units: input.swapInstructions.length ? 400_000 : 80_000 }),
      ...input.swapInstructions,
      input.ed25519,
      input.pay,
      getAddMemoInstruction({ memo: input.memo }),
    ],
  });
}
