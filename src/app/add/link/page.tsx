import { Suspense } from "react";
import { SubPage } from "@/components/shell/sub-page";
import { LinkWallet } from "@/components/screens/link-wallet";

export const metadata = { title: "Link your wallet" };

export default function Page() {
  return (
    <SubPage title="Link your wallet" back="/add">
      <Suspense fallback={<div className="h-40 animate-pulse rounded-[28px]" style={{ background: "var(--chip-neutral-bg)" }} />}>
        <LinkWallet />
      </Suspense>
    </SubPage>
  );
}
