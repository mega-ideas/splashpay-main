"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowSquareOut, CheckCircle, Pause, Prohibit, Rocket, Signature, Trash, WarningCircle } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/glass-card";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { Chip } from "@/components/shops/shop-bits";
import { Problem, Skeleton } from "@/components/business/owner-session";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { categoryLabel, type ShopStatus } from "@/lib/shops";
import { formatRinggit } from "@/lib/money";
import { solscanAccount, solscanTx } from "@/lib/config";
import { MAX_REJECT_REASON, type AdminAction } from "@/lib/shop-applications";
import { useAdmin } from "./admin-gate";
import { useWalletProof } from "@/lib/client/wallet-proof";
import { Refused, StatusChip, adminFetch, short, type AdminResult } from "./admin-list";

interface Detail {
  id: string;
  slug: string;
  name: string;
  category: string;
  city: string | null;
  status: ShopStatus;
  isDemo: boolean;
  takesOrders: boolean;
  ownerWallet: string | null;
  settlementWallet: string;
  ssmNo: string | null;
  rejectReason: string | null;
  rejectedAt: string | null;
  approvedBy: string | null;
  onchainShop: string | null;
  orderCount: number;
  settlementProof: { kind: "owner-splash-wallet" } | { kind: "owner-linked-wallet"; wallet: string; linkedAt: string } | { kind: "not-proven" };
  menu: Array<{ name: string; description: string; priceMyrSen: number; active: boolean }>;
  actions: AdminAction[];
}

interface Onchain {
  programId: string | null;
  shopPda: string | null;
  programAdmin: string | null;
  youAreProgramAdmin: boolean;
  registered: boolean;
  settlementWallet: string | null;
  status: "live" | "suspended" | null;
  ledgerPages: number;
  ready: boolean;
  problems: string[];
}

interface Built {
  wire: string;
  simulation: { ok: boolean; error: string | null };
  steps: string[];
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3 text-[15px] md:flex-row md:items-start md:justify-between md:gap-4">
      <dt className="shrink-0 text-sub">{k}</dt>
      <dd className="min-w-0 break-words font-semibold md:text-right">{children}</dd>
    </div>
  );
}

function Address({ a }: { a: string }) {
  return (
    <a href={solscanAccount(a)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 underline-offset-2 hover:underline">
      <span className="tabular break-all font-mono text-[14px]">{a}</span>
      <ArrowSquareOut size={16} className="shrink-0" aria-label="Open in Solscan" />
    </a>
  );
}

function proofText(p: Detail["settlementProof"]): { tone: "teal" | "gold"; text: string } {
  if (p.kind === "owner-splash-wallet") return { tone: "teal", text: "The owner's own Splashz wallet (proven by signature)" };
  if (p.kind === "owner-linked-wallet") return { tone: "teal", text: `A ${p.wallet.replace("_", " ")} wallet the owner linked by signing` };
  return { tone: "gold", text: "Not proven by the owner in the app (added by script). Check it with them." };
}

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export function AdminShop({ id }: { id: string }) {
  const { proof } = useAdmin();
  const getProof = useWalletProof();
  const wallet = useSplashWallet();
  const router = useRouter();
  const [res, setRes] = useState<AdminResult<Detail> | null>(null);
  const [chain, setChain] = useState<AdminResult<Onchain> | null>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reason, setReason] = useState("");
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const base = `/api/admin/shops/${encodeURIComponent(id)}`;

  useEffect(() => {
    let live = true;
    adminFetch<Detail>(base, proof).then((r) => live && setRes(r));
    return () => {
      live = false;
    };
  }, [base, proof, tick]);

  const status = res?.data?.status;
  useEffect(() => {
    if (status !== "approved" && status !== "live") return;
    let live = true;
    adminFetch<Onchain>(`${base}/onchain`, proof).then((r) => live && setChain(r));
    return () => {
      live = false;
    };
  }, [base, proof, status, tick]);

  async function act(action: AdminAction) {
    setBusy(action);
    setProblem(null);
    // Changes need a signature from the last 10 minutes, not just the session's.
    const fresh = await getProof({ fresh: true }).catch(() => null);
    if (!fresh) {
      setBusy(null);
      return setProblem("Confirm it's your wallet to make changes.");
    }
    const body =
      action === "reject"
        ? { action, reason }
        : // Approve the wallet shown on this page, not one changed since.
          action === "approve"
          ? { action, settlementWallet: res?.data?.settlementWallet }
          : { action };
    const r = await adminFetch<Detail | { deleted: true }>(base, fresh, body);
    setBusy(null);
    if (!r.ok || !r.data) return setProblem(r.error);
    if ("deleted" in r.data) return router.push("/admin");
    setRes({ ...r, data: r.data });
    setConfirmDelete(false);
    setReason("");
    reload();
  }

  async function register() {
    setBusy("register");
    setProblem(null);
    setSent(null);
    try {
      const r = await adminFetch<Built>(`${base}/onchain`, await getProof({ fresh: true }), {});
      if (!r.ok || !r.data) throw new Error(r.error ?? "Couldn't build the transaction.");
      if (!r.data.simulation.ok) throw new Error(`The test run failed: ${r.data.simulation.error ?? "unknown error"}. Nothing was sent.`);
      // The admin's own wallet signs and pays the rent. Splash's server signs nothing.
      const sig = await wallet.signAndSend(bytes(r.data.wire), { sponsor: false });
      setSent(sig);
      reload();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Couldn't register on-chain.");
    } finally {
      setBusy(null);
    }
  }

  if (!res) return <Skeleton h={320} />;
  if (!res.ok || !res.data) return <Refused res={res} />;
  const d = res.data;
  const p = proofText(d.settlementProof);
  const can = (a: AdminAction) => d.actions.includes(a);
  const onchain = chain?.ok ? chain.data : null;

  return (
    <>
      <GlassCard strong className="flex flex-col gap-2 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip status={d.status} />
          {d.isDemo ? <Chip tone="neutral">Demo shop by Move Labs</Chip> : null}
          {d.takesOrders ? <Chip tone="teal">Taking payments</Chip> : null}
        </div>
        <h2 className="text-[24px] font-bold leading-tight">{d.name}</h2>
        <p className="text-[15px] text-sub">{[categoryLabel(d.category), d.city].filter(Boolean).join(" · ")}</p>
      </GlassCard>

      <dl data-rise aria-label="What the owner sent" className="glass flex flex-col divide-y divide-line">
        <Row k="Shop page">/shops/{d.slug}</Row>
        <Row k="SSM registration number">{d.ssmNo ?? "Not given"}</Row>
        <Row k="Owner (Splashz wallet)">{d.ownerWallet ? <Address a={d.ownerWallet} /> : "No owner account (added by script)"}</Row>
        <Row k="Takings go to">
          <Address a={d.settlementWallet} />
          <span className="mt-1 block">
            <Chip tone={p.tone}>{p.text}</Chip>
          </span>
        </Row>
        <Row k="Tables">Chosen on the owner&apos;s phone; any table number works</Row>
        <Row k="Orders so far">{d.orderCount}</Row>
        {d.rejectReason && d.rejectedAt ? (
          <Row k={d.status === "rejected" ? "Not approved because" : "Last not approved because"}>
            {d.rejectReason}
            <span className="block text-[13px] font-normal text-sub">{new Date(d.rejectedAt).toLocaleString("en-MY")}</span>
          </Row>
        ) : null}
        <Row k="Approved by">{d.approvedBy ? (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(d.approvedBy) ? <Address a={d.approvedBy} /> : d.approvedBy) : "Not yet"}</Row>
      </dl>

      <section data-rise aria-labelledby="menu-h" className="flex flex-col gap-2">
        <h2 id="menu-h" className="px-1 text-[15px] font-semibold">
          Menu · {d.menu.filter((m) => m.active).length} items
        </h2>
        <ul aria-label="Menu" className="glass flex flex-col divide-y divide-line">
          {d.menu
            .filter((m) => m.active)
            .map((m) => (
              <li key={m.name} className="flex items-start justify-between gap-3 px-4 py-3 text-[15px]">
                <span className="min-w-0">
                  <span className="block font-semibold">{m.name}</span>
                  {m.description ? <span className="block text-[13px] text-sub">{m.description}</span> : null}
                </span>
                <span className="tabular shrink-0">{formatRinggit(m.priceMyrSen)}</span>
              </li>
            ))}
        </ul>
      </section>

      {d.status === "approved" || d.status === "live" ? (
        <section data-rise aria-labelledby="chain-h" className="flex flex-col gap-2">
          <h2 id="chain-h" className="px-1 text-[15px] font-semibold">
            On-chain (splash_pay program)
          </h2>
          {!chain ? (
            <Skeleton h={120} />
          ) : !onchain ? (
            <Problem text={chain.error ?? "Couldn't read the chain."} />
          ) : (
            <GlassCard rise={false} className="flex flex-col gap-3 p-5">
              {onchain.shopPda ? (
                <p className="text-[14px] text-sub">
                  Shop account <Address a={onchain.shopPda} />
                </p>
              ) : null}
              <p className="flex items-center gap-2 text-[15px] font-semibold">
                {onchain.ready ? (
                  <CheckCircle size={20} weight="fill" style={{ color: "var(--green-text)" }} aria-hidden="true" />
                ) : (
                  <WarningCircle size={20} weight="fill" style={{ color: "var(--gold-text)" }} aria-hidden="true" />
                )}
                {onchain.ready ? "Registered and ready to take payments" : "Not ready to take payments yet"}
              </p>
              {onchain.problems.length ? (
                <ul className="flex list-disc flex-col gap-1 pl-5 text-[14px] text-sub">
                  {onchain.problems.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              ) : null}
              {onchain.programAdmin && !onchain.youAreProgramAdmin && !onchain.ready ? (
                <p className="text-[14px] text-sub">
                  Only the program admin ({short(onchain.programAdmin)}) can register shops. They run register_shop and open_ledger_page with their own key; then tap
                  Check on-chain here.
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {d.status === "approved" && onchain.youAreProgramAdmin && !onchain.ready ? (
                  <PillButton onClick={register} disabled={busy !== null}>
                    <Signature size={18} weight="bold" />
                    {busy === "register" ? "Waiting for your wallet…" : "Register on-chain"}
                  </PillButton>
                ) : null}
                <PillButton variant="secondary" onClick={reload} disabled={busy !== null}>
                  Check on-chain
                </PillButton>
              </div>
              {d.status === "approved" && onchain.youAreProgramAdmin && !onchain.ready ? (
                <p className="text-[13px] text-sub">You sign it in your own wallet, which pays about 0.06 SOL of account rent. Splashz&apos;s server signs nothing.</p>
              ) : null}
              {sent ? (
                <a href={solscanTx(sent)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-semibold">
                  Sent · view on Solscan <ArrowSquareOut size={16} aria-hidden="true" />
                </a>
              ) : null}
            </GlassCard>
          )}
        </section>
      ) : null}

      {problem ? <Problem text={problem} /> : null}

      <section data-rise aria-label="Review" className="flex flex-col gap-2">
        {can("approve") ? (
          <PillButton size="lg" onClick={() => act("approve")} disabled={busy !== null}>
            <CheckCircle size={20} weight="fill" />
            {busy === "approve" ? "Approving…" : "Approve"}
          </PillButton>
        ) : null}
        {can("golive") ? (
          <PillButton size="lg" onClick={() => act("golive")} disabled={busy !== null || !onchain?.ready}>
            <Rocket size={20} weight="fill" />
            {busy === "golive" ? "Going live…" : "Go live: take payments"}
          </PillButton>
        ) : null}
        {can("pause") ? (
          <PillButton size="lg" variant="secondary" onClick={() => act("pause")} disabled={busy !== null}>
            <Pause size={20} weight="fill" />
            {busy === "pause" ? "Pausing…" : "Pause payments"}
          </PillButton>
        ) : null}
        {can("pause") ? <p className="px-1 text-[13px] text-sub">Pausing stops new orders. The shop stays listed as not taking orders.</p> : null}

        {can("reject") ? (
          <GlassCard rise={false} className="flex flex-col gap-2 p-4">
            <label htmlFor="reject-reason" className="text-[15px] font-semibold">
              Reject with a reason
            </label>
            <p id="reject-reason-hint" className="text-[13px] text-sub">
              The owner sees this and can fix it and send it again. For spam or tests, delete the application instead.
            </p>
            <textarea
              id="reject-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={MAX_REJECT_REASON}
              rows={3}
              aria-describedby="reject-reason-hint reject-reason-count"
              placeholder="e.g. The SSM number doesn't match the shop name."
              className="glass w-full resize-none px-4 py-3 text-[16px] placeholder:text-faint"
              style={{ borderRadius: 16 }}
            />
            <span id="reject-reason-count" className="tabular self-end text-[12px] text-sub">
              {reason.length}/{MAX_REJECT_REASON}
            </span>
            <PillButton variant="secondary" onClick={() => act("reject")} disabled={busy !== null || reason.trim() === ""} className="self-start">
              <Prohibit size={18} weight="bold" />
              {busy === "reject" ? "Rejecting…" : "Reject"}
            </PillButton>
          </GlassCard>
        ) : null}

        {can("delete") ? (
          confirmDelete ? (
            <GlassCard rise={false} className="flex flex-col gap-2 p-4">
              <p className="text-[15px] font-semibold">Delete this application for good?</p>
              <p className="text-[13px] text-sub">The shop and its menu are removed. The owner can apply again.</p>
              <div className="flex flex-wrap gap-2">
                <PillButton onClick={() => act("delete")} disabled={busy !== null}>
                  <Trash size={18} weight="bold" />
                  {busy === "delete" ? "Deleting…" : "Yes, delete"}
                </PillButton>
                <PillButton variant="secondary" onClick={() => setConfirmDelete(false)}>
                  Keep it
                </PillButton>
              </div>
            </GlassCard>
          ) : (
            <PillButton variant="secondary" onClick={() => setConfirmDelete(true)} disabled={busy !== null}>
              <Trash size={18} weight="bold" />
              Delete application
            </PillButton>
          )
        ) : null}
        <PillLink href="/admin" variant="ghost">
          All shops
        </PillLink>
      </section>
    </>
  );
}
