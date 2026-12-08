import { SubPage } from "@/components/shell/sub-page";
import { MeScreen } from "@/components/me/me-screen";
import { MeHeaderActions } from "@/components/me/me-sheets";
import pkg from "../../../package.json";

export const metadata = { title: "Me" };

export default function Page() {
  return (
    <SubPage title="Me" back="/" action={<MeHeaderActions />}>
      {/* Read on the server, so only the version string reaches the browser. */}
      <MeScreen version={pkg.version} />
    </SubPage>
  );
}
