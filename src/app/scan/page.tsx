"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ClipboardText } from "@phosphor-icons/react";
import { classifyScan } from "@/lib/qr";
import { useSyncExternalStore } from "react";

// Scan is dark in both themes (spec 3). Uses the browser's BarcodeDetector
// where it exists; otherwise the camera still shows and a paste box works.

const AIM = "Point at a Splash table QR";

type Detector = { detect: (src: CanvasImageSource) => Promise<Array<{ rawValue: string }>> };

export default function ScanPage() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState(AIM);
  const supported = useSyncExternalStore(
    () => () => {},
    () => "BarcodeDetector" in window,
    () => true,
  );
  const [paste, setPaste] = useState("");

  function handle(raw: string) {
    const r = classifyScan(raw);
    if (r.kind === "menu") router.push(r.path);
    else if (r.kind === "duitnow") router.push("/scan/duitnow");
    else if (r.kind === "solana-address") setMessage("That's a Solana address. Sending to addresses is coming soon.");
    else setMessage("That QR isn't a Splash table QR.");
  }

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const Ctor = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (!video.current || stopped) return;
        video.current.srcObject = stream;
        await video.current.play();
        if (!Ctor) return;
        const detector = new Ctor({ formats: ["qr_code"] });
        const loop = async () => {
          if (stopped || !video.current) return;
          try {
            const codes = await detector.detect(video.current);
            if (codes[0]?.rawValue) {
              stopped = true;
              handle(codes[0].rawValue);
              return;
            }
          } catch {
            /* frame not ready */
          }
          raf = window.setTimeout(loop, 250) as unknown as number;
        };
        void loop();
      } catch {
        // Don't overwrite the answer to a link pasted while the camera was starting.
        setMessage((m) => (m === AIM ? "Camera is off. Allow camera access, or paste the link below." : m));
      }
    })();

    return () => {
      stopped = true;
      window.clearTimeout(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main data-theme="dark" className="fixed inset-0 z-10 flex flex-col bg-[#0b0806] text-[#f7efe4]">
      <video ref={video} className="absolute inset-0 h-full w-full object-cover opacity-80" playsInline muted aria-hidden="true" />
      <div className="relative flex items-center justify-between px-4 pt-[calc(14px+env(safe-area-inset-top))]">
        <Link href="/" aria-label="Back" className="glass press grid h-12 w-12 place-items-center rounded-full" style={{ borderRadius: 999 }}>
          <ArrowLeft size={22} />
        </Link>
        <span className="glass rounded-full px-4 py-2 text-[14px] font-semibold" style={{ borderRadius: 999 }}>
          Scan
        </span>
      </div>

      <div className="relative flex flex-1 items-center justify-center">
        <div className="relative h-64 w-64 rounded-[36px]" style={{ boxShadow: "0 0 0 2000px rgba(0,0,0,.45)" }}>
          {["left-0 top-0 border-l-4 border-t-4 rounded-tl-[36px]", "right-0 top-0 border-r-4 border-t-4 rounded-tr-[36px]", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-[36px]", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-[36px]"].map((c) => (
            <span key={c} className={`absolute h-14 w-14 ${c}`} style={{ borderColor: "#f4d38a" }} aria-hidden="true" />
          ))}
          <span
            className="absolute inset-x-6 top-1/2 h-0.5 rounded-full"
            style={{ background: "#f4d38a", boxShadow: "0 0 18px #f4d38a", animation: "scanline 2.4s ease-in-out infinite" }}
            aria-hidden="true"
          />
        </div>
      </div>

      <div className="relative px-4 pb-[calc(20px+env(safe-area-inset-bottom))]">
        <p role="status" className="mb-3 text-center text-[15px]">
          {message}
        </p>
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
            placeholder={supported ? "Or paste a table link" : "Paste a table link"}
            aria-label="Table link"
            className="min-h-11 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#f7efe4]/50"
          />
          <button type="submit" className="btn-primary press min-h-11 rounded-full px-4 text-[15px] font-semibold">
            Open
          </button>
        </form>
      </div>
    </main>
  );
}
