// An old link: the rail said «Discounts» and pointed at a path that never existed. The coupons screen is
// where the discounts live, so this path sends people there instead of answering 404.
import { redirect } from "next/navigation";

export default function DiscountsPage() {
  redirect("/coupons");
}
