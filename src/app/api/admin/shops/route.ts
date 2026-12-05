import { handle, json } from "@/server/http";
import { listForAdmin, requireAdmin } from "@/server/admin";

// Admin: every shop, applications first. Wallet proof from an ADMIN_WALLETS wallet.
export async function GET(req: Request) {
  try {
    const admin = requireAdmin(req);
    return json({ admin, shops: await listForAdmin() });
  } catch (e) {
    return handle(e);
  }
}
