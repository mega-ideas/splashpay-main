import type { Metadata } from "next";
import { ArrowSquareOut, Bank, Envelope, Globe, Storefront } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { GlassCard } from "@/components/glass/glass-card";
import { Orb } from "@/components/glass/orb";
import { PillButton, PillLink } from "@/components/glass/pill-button";
import { SetupBanner } from "@/components/business/setup-frame";
import { MyShopChip } from "@/components/business/application-status";
import { Chip } from "@/components/shops/shop-bits";

export const metadata: Metadata = { title: "Splashz for business" };

// Shop set-up is real (owners apply, a Splash admin approves). B2B and
// Treasury are link-outs only; "Email link" opens the person's own mail app.

const B2B_URL = "https://splashz.xyz";
const mailto = (subject: string, url: string) =>
  `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`Open this on a computer: ${url}`)}`;

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="flex list-disc flex-col gap-1 pl-5 text-[14px] text-sub">
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

export default function BusinessPage() {
  return (
    <SubPage title="Splashz for business">
      <p data-rise className="px-1 text-[15px] text-sub">
        Run a shop? Set it up here and a Splashz admin approves it. B2B and Treasury open on desktop. Verified businesses only.
      </p>

      <GlassCard className="flex flex-col gap-3 p-5">
        <div className="flex items-center gap-3">
          <Orb tone="gold" size="lg">
            <Storefront size={26} weight="fill" />
          </Orb>
          <div className="min-w-0">
            <h2 className="text-[18px] font-bold leading-tight">Get paid as a shop</h2>
            <p className="text-[13px] text-sub">Splashz Menus and table QR</p>
          </div>
        </div>
        <Bullets items={["Your menu on a table QR", "Get paid in MYRC or USDC, in seconds", "Money goes straight to your own wallet"]} />
        <SetupBanner />
        <MyShopChip />
        <div className="flex flex-wrap gap-2">
          <PillLink href="/business/shop/start">Set up your shop</PillLink>
          <PillLink href="/business/shop/ready" variant="secondary">
            Check my application
          </PillLink>
        </div>
      </GlassCard>

      <GlassCard className="flex flex-col gap-3 p-5">
        <div className="flex items-center gap-3">
          <Orb tone="blue" size="lg">
            <Globe size={26} weight="fill" />
          </Orb>
          <div className="min-w-0">
            <h2 className="text-[18px] font-bold leading-tight">Splashz B2B</h2>
            <p className="text-[13px] text-sub">splashz.xyz · on desktop</p>
          </div>
        </div>
        <Bullets items={["Cross-border business payments in stablecoins", "Global, with Southeast Asia first", "Invoices, approvals and payouts for teams"]} />
        <div className="flex flex-wrap gap-2">
          <PillLink href={mailto("Splashz B2B", B2B_URL)} variant="secondary">
            <Envelope size={18} />
            Email link
          </PillLink>
          <a
            href={B2B_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="press btn-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold"
          >
            Open desktop
            <ArrowSquareOut size={18} aria-hidden="true" />
          </a>
        </div>
      </GlassCard>

      <GlassCard className="flex flex-col gap-3 p-5">
        <div className="flex items-center gap-3">
          <Orb tone="violet" size="lg">
            <Bank size={26} weight="fill" />
          </Orb>
          <div className="min-w-0">
            <h2 className="text-[18px] font-bold leading-tight">Splashz Treasury by Move Labs</h2>
            <p className="text-[13px] text-sub">For verified businesses</p>
          </div>
        </div>
        <Bullets items={["Treasury tools for companies", "Opens after business verification"]} />
        <div className="flex flex-wrap items-center gap-2">
          <PillButton disabled variant="secondary">
            Verify business
          </PillButton>
          <Chip tone="gold">Coming soon</Chip>
        </div>
      </GlassCard>

      <p data-rise className="px-1 text-center text-[12px] text-faint">
        Splashz never holds your money. Shops are paid straight to their own wallet.
      </p>
    </SubPage>
  );
}
