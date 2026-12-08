import { z } from "zod";
import { handle, json } from "@/server/http";
import { act, detailForAdmin, requireAdmin } from "@/server/admin";

// The reason is checked in act() (rejectReasonSchema) so the admin sees its message.
// Approve also sends the settlement wallet the admin saw; act() refuses it if it changed.
const Body = z
  .object({
    action: z.enum(["approve", "reject", "golive", "pause", "delete"]),
    reason: z.string().max(2000).optional(),
    settlementWallet: z.string().max(64).optional(),
  })
  .strict();

// Admin: one shop with everything the owner sent, and the review actions.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    requireAdmin(req);
    const { id } = await ctx.params;
    return json(await detailForAdmin(id));
  } catch (e) {
    return handle(e);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = requireAdmin(req, { fresh: true });
    const { id } = await ctx.params;
    const { action, reason, settlementWallet } = Body.parse(await req.json());
    return json(await act(id, action, admin, { reason, settlementWallet }));
  } catch (e) {
    return handle(e);
  }
}
