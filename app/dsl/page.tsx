// Closed: the program and the prompt on this screen are constants written in the page itself, not
// the project's rows — a reference sheet for whoever changes the compiler, not a screen a merchant
// works in. The brain it describes is at /project.
import { ScreenClosed } from "@/components/screen-closed";

export default function Page() {
  return (
    <ScreenClosed
      title="لغة التسويق"
      reason="كانت شاشة مرجعية للمطوّرين: البرنامج والبرومت مكتوبين جوّاها كنص ثابت، مش من بيانات مشروعك. اللي بتشتغل عليه فعلًا هو البراند برين."
      movedTo={{ href: "/project", label: "افتح البراند برين" }}
    />
  );
}
