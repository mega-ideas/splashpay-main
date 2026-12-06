"use client";

import Link from "next/link";
import { ArrowSquareOut } from "@phosphor-icons/react";
import { Sheet } from "@/components/glass/sheet";
import { PillButton } from "@/components/glass/pill-button";
import { EXCHANGES, EXCHANGES_CHECKED, SC_LIST_URL } from "@/lib/market";

/**
 * Where to buy a coin: exchanges registered with the Securities Commission
 * Malaysia. Text only, no logos. Each opens the exchange's own site; Splash
 * doesn't sell crypto, isn't the seller and takes no fee.
 */
export function BuySheet({ open, onClose, symbol }: { open: boolean; onClose: () => void; symbol: string }) {
  const title = `Buy ${symbol} on a regulated exchange`;
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-4">
        <div>
          <h3 className="text-[20px] font-bold leading-tight tracking-tight">{title}</h3>
          <p className="mt-1.5 text-[14px] text-sub">
            Splashz doesn&apos;t sell crypto. These exchanges are registered with the Securities Commission Malaysia. Check that the one you pick
            lists {symbol}.
          </p>
        </div>

        <ul className="flex flex-col gap-1.5">
          {EXCHANGES.map((x) => (
            <li key={x.name}>
              <a
                href={x.url}
                target="_blank"
                rel="noopener noreferrer"
                className="press flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2"
                style={{ background: "var(--surface-2)" }}
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[13px] font-bold text-ink" style={{ background: "var(--chip-neutral-bg)" }} aria-hidden="true">
                  {x.badge}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-tight">{x.name}</span>
                  <span className="block text-[12px] text-sub">{x.note}</span>
                </span>
                <ArrowSquareOut size={20} className="shrink-0 text-sub" aria-hidden="true" />
                <span className="sr-only">(opens the exchange&apos;s site in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>

        <p className="text-[13px] text-sub">
          You&apos;ll leave Splashz. The exchange is the seller and sets its own fees; Splashz takes no fee. Then send it to your Splashz wallet.{" "}
          <Link href="/receive" className="font-semibold text-teal underline-offset-2 hover:underline">
            Show my address
          </Link>
        </p>
        <p className="text-[12px] text-faint">
          List as of {EXCHANGES_CHECKED}, from the Securities Commission Malaysia. Check{" "}
          <a href={SC_LIST_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            sc.com.my
          </a>{" "}
          for the latest.
        </p>

        <PillButton variant="secondary" size="lg" onClick={onClose}>
          Not now
        </PillButton>
      </div>
    </Sheet>
  );
}
