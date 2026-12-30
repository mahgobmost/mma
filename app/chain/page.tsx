// Closed: the fourteen steps are written by the chain route and read here, but nothing in the app
// starts that chain — the run console at /run is what actually executes the stages.
import { redirect } from "next/navigation";

export default function Page() {
  redirect("/run");
}
