"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowSquareOut, Check } from "@phosphor-icons/react";
import { Sheet } from "@/components/glass/sheet";
import { PillButton } from "@/components/glass/pill-button";
import { listedOn } from "@/lib/coin-listings";
import { REGULATED_EXCHANGES } from "@/lib/exchanges";
import { HATA, hataUrl, type Exchange } from "@/lib/market";
import { COUNTRIES, COUNTRY_NAME, COUNTRY_STORAGE_KEY, parseCountry, type Country } from "@/lib/regions";
import { useStored } from "@/lib/client/storage";
import { cn } from "@/lib/cn";

// NEXT_PUBLIC_ values are inlined at build time, so read it by its full name.
const HATA_LINK = hataUrl(process.env.NEXT_PUBLIC_HATA_SIGNUP_URL);

/** Which of Hata and Luno lists this coin (Malaysia only; we track no other lists). */
function listsCoin(x: Exchange, coinId: string | null): boolean | null {
  if (!coinId) return null;
  const on = listedOn(coinId);
  if (x.name === HATA.name) return on.includes("hata");
  if (x.name === "Luno Malaysia") return on.includes("luno");
  return null;
}

/**
 * "Buy on a regulated exchange": exchanges licensed or registered where the
 * person lives, from that country's regulator. Starts on the country the
 * server guessed from the connection; the person can change it, and the choice
 * stays on this device. Text only, no logos. Each opens the exchange's own
 * site: Splashz doesn't sell crypto, isn't the seller and takes no fee.
 */
export function BuySheet({
  open,
  onClose,
  symbol,
  coinId = null,
  initialCountry,
}: {
  open: boolean;
  onClose: () => void;
  symbol: string;
  /** CoinGecko id, to show which Malaysian exchanges list the coin. */
  coinId?: string | null;
  initialCountry: Country;
}) {
  const saved = parseCountry(useStored("local", COUNTRY_STORAGE_KEY));
  const [picked, setPicked] = useState<Country | null>(null);
  const country = picked ?? saved ?? initialCountry;
  const region = REGULATED_EXCHANGES[country];
  const pick = (c: Country) => {
    setPicked(c);
    try {
      localStorage.setItem(COUNTRY_STORAGE_KEY, c);
    } catch {
      /* private mode: the choice lasts this visit */
    }
  };

  // Exchanges that list the coin first (Malaysia), otherwise the register's order.
  const rows = region.exchanges
    .map((x) => ({ x, lists: listsCoin(x, coinId) }))
    .sort((a, b) => Number(b.lists === true) - Number(a.lists === true));
  const title = `Buy ${symbol} on a regulated exchange`;

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-4">
        <div>
          <h3 className="text-[20px] font-bold leading-tight tracking-tight">{title}</h3>
          <p className="mt-1.5 text-[14px] text-sub">Splashz doesn&apos;t sell crypto. Pick an exchange licensed where you live.</p>
        </div>

        <div role="radiogroup" aria-label="Your country" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
          {COUNTRIES.map((c) => {
            const on = c === country;
            return (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => pick(c)}
                className={cn(
                  "press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold",
                  on ? "border-ink text-ink" : "border-line text-sub",
                )}
                style={{ background: on ? "var(--surface)" : "transparent" }}
              >
                {on ? <Check size={14} weight="bold" aria-hidden="true" /> : null}
                {COUNTRY_NAME[c]}
              </button>
            );
          })}
        </div>

        {region.note ? <p className="text-[13px] text-sub">{region.note}</p> : null}

        {rows.length > 0 ? (
          <ul className="flex flex-col gap-1.5" aria-label={`Exchanges in ${COUNTRY_NAME[country]}`}>
            {rows.map(({ x, lists }) => (
              <li key={x.name}>
                <a
                  href={x.name === HATA.name ? HATA_LINK : x.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="press flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2"
                  style={{ background: "var(--surface-2)" }}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[13px] font-bold text-ink" style={{ background: "var(--chip-neutral-bg)" }} aria-hidden="true">
                    {x.badge}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[15px] font-semibold leading-tight">{x.name}</span>
                      {lists === true ? (
                        <span className="shrink-0 rounded-full px-1.5 text-[11px] font-semibold leading-[18px]" style={{ background: "var(--chip-green-bg)", color: "var(--green-text)" }}>
                          Lists {symbol}
                        </span>
                      ) : null}
                    </span>
                    <span className="block text-[12px] text-sub">{lists === false ? `Doesn't list ${symbol} yet` : x.note}</span>
                  </span>
                  <ArrowSquareOut size={20} className="shrink-0 text-sub" aria-hidden="true" />
                  <span className="sr-only">(opens the exchange&apos;s site in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl p-4 text-[14px]" style={{ background: "var(--surface-2)" }}>
            We don&apos;t know of an exchange licensed in {COUNTRY_NAME[country]} yet. Check with the {region.regulator} before you use one.
          </p>
        )}

        <p className="text-[13px] text-sub">
          You&apos;ll leave Splashz. The exchange is the seller and sets its own fees; Splashz takes no fee. Then send it to your Splashz wallet.{" "}
          <Link href="/receive" className="font-semibold text-teal underline-offset-2 hover:underline">
            Show my address
          </Link>
        </p>
        {region.registerUrl ? (
          <p className="text-[12px] text-sub">
            List as of {region.checked}, from the {region.regulator}. Check{" "}
            <a href={region.registerUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              the register
            </a>{" "}
            for the latest.
          </p>
        ) : null}

        <PillButton variant="secondary" size="lg" onClick={onClose}>
          Not now
        </PillButton>
      </div>
    </Sheet>
  );
}
