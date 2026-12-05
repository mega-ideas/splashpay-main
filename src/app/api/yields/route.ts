import { getVaultYields } from "@/server/yields";
import { handle, json } from "@/server/http";

// Explore vaults: a fixed list with DeFiLlama rates, display only. Only
// Jupiter Lend USDC is actionable (see /api/earn); the rest are information.
export async function GET() {
  try {
    return json(await getVaultYields());
  } catch (e) {
    return handle(e);
  }
}
