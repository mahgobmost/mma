// Closed: this screen was the older half of the same A/B experiment flow. /experiments does the
// same three things (create an experiment, record its numbers, decide a winner) with the variants
// table and the confidence rules, so the route keeps its link and lands there instead.
import { redirect } from "next/navigation";

export default function Page() {
  redirect("/experiments");
}
