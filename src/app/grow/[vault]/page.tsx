import { notFound } from "next/navigation";
import { SubPage } from "@/components/shell/sub-page";
import { VaultDetailScreen } from "@/components/grow/vault-detail";
import { VAULTS, vaultBySlug } from "@/lib/yields";

export function generateStaticParams() {
  return VAULTS.map((v) => ({ vault: v.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ vault: string }> }) {
  const v = vaultBySlug((await params).vault);
  return { title: v?.name ?? "Vault" };
}

export default async function Page({ params }: { params: Promise<{ vault: string }> }) {
  const { vault } = await params;
  const v = vaultBySlug(vault);
  if (!v) notFound();
  return (
    <SubPage title={v.name} back="/grow/explore">
      <VaultDetailScreen slug={v.slug} />
    </SubPage>
  );
}
