import { z } from "zod";
import { handle, json } from "@/server/http";
import { act, detailForAdmin, requireAdmin } from "@/server/admin";

const Body = z.object({ action: z.enum(["approve", "golive", "pause", "delete"]) }).strict();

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
    const admin = requireAdmin(req);
    const { id } = await ctx.params;
    const { action } = Body.parse(await req.json());
    return json(await act(id, action, admin));
  } catch (e) {
    return handle(e);
  }
}
