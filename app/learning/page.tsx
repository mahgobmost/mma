// Closed: the learning loop read only. It proposed nothing on a real workspace and offered no
// action — the numbers it read (stage calls, versions, experiments) are on the observability screen,
// and what a person can act on is the experiment and the brain field itself.
import { redirect } from "next/navigation";

export default function Page() {
  redirect("/obs");
}
