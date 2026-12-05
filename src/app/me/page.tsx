import Link from "next/link";
import { DotsNine } from "@phosphor-icons/react/dist/ssr";
import { SubPage } from "@/components/shell/sub-page";
import { MeScreen } from "@/components/me/me-screen";

export const metadata = { title: "Me" };

export default function Page() {
  return (
    <SubPage
      title="Me"
      back="/"
      action={
        <Link href="/more" aria-label="More" className="glass press grid h-12 w-12 place-items-center rounded-full" style={{ borderRadius: 999 }}>
          <DotsNine size={22} />
        </Link>
      }
    >
      <MeScreen />
    </SubPage>
  );
}
