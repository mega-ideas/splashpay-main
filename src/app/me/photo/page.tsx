import { SubPage } from "@/components/shell/sub-page";
import { PhotoScreen } from "@/components/me/photo-screen";

export const metadata = { title: "Profile photo" };

export default function Page() {
  return (
    <SubPage title="Profile photo" back="/me">
      <PhotoScreen />
    </SubPage>
  );
}
