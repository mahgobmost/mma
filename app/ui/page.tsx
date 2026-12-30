// Closed: the component library is a reference for whoever builds the screens, not a place a
// merchant works. The screens themselves are where the components are used.
import { ScreenClosed } from "@/components/screen-closed";

export default function Page() {
  return (
    <ScreenClosed
      title="مكتبة المكوّنات"
      reason="كانت كتالوج للمكوّنات اللي الشاشات مبنية منها — مرجع للمطوّر، مش شاشة شغل. التصميم بيتظبط من المحرر والثيمات."
      movedTo={{ href: "/studio", label: "افتح المحرر والثيمات" }}
    />
  );
}
