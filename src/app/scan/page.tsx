"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CaretRight, ClipboardText, ImageSquare, QrCode, Storefront } from "@phosphor-icons/react";
import { QrSvg } from "@/components/pay/qr-svg";
import { useSplashWallet } from "@/components/wallet/wallet-provider";
import { useJson } from "@/lib/client/hooks";
import { LOCAL_QR_INFO, classifyScan, parseMenuPath, scanDestination, uniqueCodes, type ScanResult } from "@/lib/qr";
import { tableLabel } from "@/lib/orders/pay";
import type { ShopsResponse } from "@/lib/shops";
import { cn } from "@/lib/cn";

// Scan is dark in both themes (spec 3). Uses the browser's BarcodeDetector
// where it exists; elsewhere (Safari on iPhone) it decodes camera frames with
// jsQR a few times a second. A paste box and a photo picker always work.

const AIM = "Point at a shop, café table or friend's QR";
const READS = ["Splashz Menus", "Solana Pay", "DuitNow, QRIS, PromptPay (soon)"];
const NOT_OURS = "That QR isn't a Splashz table QR.";
/** After an unknown code, how long before the camera reads again. */
const RESCAN_MS = 1500;

type Detector = { detect: (src: CanvasImageSource) => Promise<Array<{ rawValue: string }>> };
type DetectorCtor = new (o: { formats: string[] }) => Detector;

/** Title and subtitle for a code in the "2 QR codes found" chooser. */
function describe(r: ScanResult, names: Record<string, string>): { title: string; sub: string } {
  if (r.kind === "menu") {
    const t = parseMenuPath(r.path);
    return { title: t ? `${names[t.shop] ?? t.shop} · ${tableLabel(t.table)}` : "Splashz Menus", sub: "Splashz Menus · open the menu and order" };
  }
  if (r.kind === "local-qr") return { title: LOCAL_QR_INFO[r.network].name, sub: `Bank QR in ${LOCAL_QR_INFO[r.network].country} · coming soon` };
  if (r.kind === "solana-pay") return { title: "Solana Pay request", sub: "Solana Pay · coming soon" };
  if (r.kind === "solana-address") return { title: "Solana address", sub: "Sending to addresses · coming soon" };
  return { title: "Other QR code", sub: "Splashz can't read this one" };
}

export default function ScanPage() {
  const router = useRouter();
  const wallet = useSplashWallet();
  const video = useRef<HTMLVideoElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<"scan" | "mine">("scan");
  const [message, setMessage] = useState(AIM);
  const [found, setFound] = useState<string[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [round, setRound] = useState(0);
  const hasDetector = useSyncExternalStore(
    () => () => {},
    () => "BarcodeDetector" in window,
    () => true,
  );
  const [paste, setPaste] = useState("");
  const shops = useJson<ShopsResponse>("/api/shops");

  const rescan = useRef(0);
  useEffect(() => () => window.clearTimeout(rescan.current), []);

  /** Open what a code points at. `fromCamera`: the camera stopped to read it. */
  function handle(raw: string, fromCamera = false) {
    const dest = scanDestination(classifyScan(raw));
    if (dest) return router.push(dest);
    setMessage(NOT_OURS);
    // Picked from the chooser: closing it starts the camera again.
    setFound([]);
    // The camera stops on every read. Look again shortly; the message stays up.
    if (fromCamera) {
      window.clearTimeout(rescan.current);
      rescan.current = window.setTimeout(() => setRound((r) => r + 1), RESCAN_MS);
    }
  }

  function gotCodes(codes: string[], fromCamera = false) {
    const list = uniqueCodes(codes);
    if (list.length === 1) handle(list[0]!, fromCamera);
    else if (list.length > 1) setFound(list);
  }

  // Camera and decoding, only while the Scan tab is showing.
  useEffect(() => {
    if (tab !== "scan" || found.length > 0) return;
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (!video.current || stopped) return;
        video.current.srcObject = stream;
        await video.current.play();

        let detector: Detector | null = null;
        try {
          detector = Ctor ? new Ctor({ formats: ["qr_code"] }) : null;
        } catch {
          detector = null;
        }
        // No BarcodeDetector (Safari): load jsQR only now, and throttle it.
        const fallback = detector ? null : await import("@/lib/qr-decode");
        const canvas = document.createElement("canvas");
        let frame = 0;
        const loop = async () => {
          if (stopped || !video.current) return;
          try {
            const codes = detector
              ? (await detector.detect(video.current)).map((c) => c.rawValue)
              : fallback!.decodeQrVideoFrame(video.current, frame++, canvas);
            if (uniqueCodes(codes).length > 0) {
              stopped = true;
              gotCodes(codes, true);
              return;
            }
          } catch {
            /* frame not ready */
          }
          timer = window.setTimeout(loop, detector ? 250 : 300);
        };
        void loop();
      } catch {
        // Don't overwrite the answer to a link pasted while the camera was starting.
        setMessage((m) => (m === AIM ? "Camera is off. Allow camera access, or paste the link below." : m));
      }
    })();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, found.length, round]);

  // Shop names for the chooser (best effort; the slug shows meanwhile).
  useEffect(() => {
    const slugs = [
      ...new Set(
        found.map(classifyScan).flatMap((r) => {
          const t = r.kind === "menu" ? parseMenuPath(r.path) : null;
          return t ? [t.shop] : [];
        }),
      ),
    ];
    const ctrl = new AbortController();
    for (const slug of slugs) {
      fetch(`/api/shops/${slug}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((b: { name?: string } | null) => {
          if (b?.name) setNames((n) => ({ ...n, [slug]: b.name! }));
        })
        .catch(() => {});
    }
    return () => ctrl.abort();
  }, [found]);

  async function fromPhoto(file: File | undefined) {
    if (!file) return;
    try {
      const { decodeQrImageFile } = await import("@/lib/qr-decode");
      const codes = await decodeQrImageFile(file);
      if (codes.length === 0) setMessage("No QR code in that photo.");
      else gotCodes(codes);
    } catch {
      setMessage("Couldn't read that photo.");
    }
  }

  const shopCount = shops.data?.count ?? null;

  return (
    <main data-theme="dark" className="fixed inset-0 z-10 flex flex-col bg-[#050507] text-white">
      {tab === "scan" ? (
        <video ref={video} className="absolute inset-0 h-full w-full object-cover opacity-80" playsInline muted aria-hidden="true" />
      ) : null}
      <div className="relative flex items-center gap-3 px-4 pt-[calc(14px+env(safe-area-inset-top))]">
        <Link href="/" aria-label="Back" className="glass press grid h-12 w-12 shrink-0 place-items-center rounded-full" style={{ borderRadius: 999 }}>
          <ArrowLeft size={22} />
        </Link>
        <div role="tablist" aria-label="Scan or show my QR" className="glass flex flex-1 rounded-full p-1" style={{ borderRadius: 999 }}>
          {(
            [
              ["scan", "Scan"],
              ["mine", "My QR"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn("min-h-11 flex-1 rounded-full text-[15px] font-semibold", tab === id ? "btn-primary" : "text-sub")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "mine" ? (
        <div className="relative flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          {wallet.address ? (
            <>
              <QrSvg value={wallet.address} label="QR code of your Solana address" className="w-[240px]" />
              <p className="tabular font-mono text-[13px] text-sub">
                {wallet.address.slice(0, 6)}…{wallet.address.slice(-6)}
              </p>
              <p className="text-[14px] text-sub">
                Friends on Splashz can send to your @handle. Other Solana wallets can send USDC to this address. Splashz never holds your money.
              </p>
              <Link href="/receive" className="btn-secondary press inline-flex min-h-11 items-center rounded-full px-5 font-semibold">
                Copy address on Receive
              </Link>
            </>
          ) : (
            <>
              <QrCode size={48} aria-hidden="true" />
              <p className="text-[16px]">Sign in to show your QR.</p>
              <Link href="/receive" className="btn-primary press inline-flex min-h-11 items-center rounded-full px-5 font-semibold">
                Go to Receive
              </Link>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="relative flex flex-1 flex-col items-center justify-center gap-4">
            <div className="relative h-60 w-60 rounded-[36px]" style={{ boxShadow: "0 0 0 2000px var(--scrim)" }}>
              {["left-0 top-0 border-l-4 border-t-4 rounded-tl-[36px]", "right-0 top-0 border-r-4 border-t-4 rounded-tr-[36px]", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-[36px]", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-[36px]"].map((c) => (
                <span key={c} className={`absolute h-14 w-14 ${c}`} style={{ borderColor: "var(--accent)" }} aria-hidden="true" />
              ))}
              <span
                className="absolute inset-x-6 top-1/2 h-0.5 rounded-full"
                style={{ background: "var(--accent)", animation: "scanline 2.4s ease-in-out infinite" }}
                aria-hidden="true"
              />
            </div>
            <ul aria-label="Splashz reads" className="flex flex-wrap justify-center gap-2 px-4">
              {READS.map((r) => (
                <li key={r} className="glass rounded-full px-3 py-1 text-[12px] font-semibold" style={{ borderRadius: 999 }}>
                  {r}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative flex flex-col gap-3 px-4 pb-[calc(20px+env(safe-area-inset-bottom))]">
            {found.length > 1 ? (
              <section aria-labelledby="found-title" className="glass rounded-[24px] p-3" style={{ borderRadius: 24 }}>
                <h2 id="found-title" className="px-1 pb-1 text-[15px] font-bold">
                  {found.length} QR codes found
                </h2>
                <ul>
                  {found.map((raw) => {
                    const d = describe(classifyScan(raw), names);
                    return (
                      <li key={raw}>
                        <button type="button" onClick={() => handle(raw)} className="press flex min-h-14 w-full items-center gap-3 rounded-2xl px-2 text-left">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-semibold">{d.title}</span>
                            <span className="block text-[13px] text-sub">{d.sub}</span>
                          </span>
                          <CaretRight size={16} aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    setFound([]);
                    setRound((r) => r + 1);
                  }}
                  className="mt-1 min-h-11 w-full rounded-full text-[14px] font-semibold text-sub"
                >
                  Scan again
                </button>
              </section>
            ) : (
              <p role="status" className="text-center text-[15px]">
                {message}
              </p>
            )}

            <form
              className="glass flex items-center gap-2 rounded-full p-1.5 pl-4"
              style={{ borderRadius: 999 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (paste) handle(paste);
              }}
            >
              <ClipboardText size={20} aria-hidden="true" />
              <input
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                placeholder={hasDetector ? "Or paste a table link" : "Paste a table link"}
                aria-label="Table link"
                className="min-h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-sub"
              />
              <button
                type="button"
                aria-label="Scan a photo"
                onClick={() => photo.current?.click()}
                className="press grid h-11 w-11 shrink-0 place-items-center rounded-full"
              >
                <ImageSquare size={20} />
              </button>
              <button type="submit" className="btn-primary press min-h-11 rounded-full px-4 text-[15px] font-semibold">
                Open
              </button>
            </form>
            <input
              ref={photo}
              type="file"
              accept="image/*"
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
              onChange={(e) => {
                void fromPhoto(e.target.files?.[0]);
                e.target.value = "";
              }}
            />

            <Link href="/shops" className="glass press flex min-h-16 items-center gap-3 rounded-[20px] p-3" style={{ borderRadius: 20 }}>
              <span className="orb orb-gold grid h-11 w-11 shrink-0 place-items-center" aria-hidden="true">
                <Storefront size={20} weight="fill" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold">Shops on Splashz</span>
                <span className="block text-[13px] text-sub">
                  {shopCount === null ? "See where you can pay with Splashz" : `${shopCount} shop${shopCount === 1 ? " has" : "s have"} joined Splashz Menus`}
                </span>
              </span>
              <CaretRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </>
      )}
    </main>
  );
}
