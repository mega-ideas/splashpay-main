import { handle, json } from "@/server/http";
import { buildRegisterTransaction, onchainStatus, requireAdmin } from "@/server/admin";

// Admin: is the shop registered on-chain, and the register_shop transaction
// for the program admin to sign in their own wallet. The server signs nothing.

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = requireAdmin(req);
    const { id } = await ctx.params;
    return json(await onchainStatus(id, admin));
  } catch (e) {
    return handle(e);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = requireAdmin(req, { fresh: true });
    const { id } = await ctx.params;
    return json(await buildRegisterTransaction(id, admin));
  } catch (e) {
    return handle(e);
  }
}
