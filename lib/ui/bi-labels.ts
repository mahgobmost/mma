// What a `/bi` metric reads, in the merchant's words.
//
// `lib/bi/metrics.ts` names its sources the way the database does — `landing_orders.total`,
// `products.products.cost`. Those paths are right for the code that computes the number and wrong for
// the screen: a merchant reading «المصدر» should see «إجمالي الأوردر», not a schema path. Every input
// the metrics file can declare has an entry here; `inputLabel` is the only way a source reaches the
// page, so nothing raw gets through.
const INPUT_LABELS: Record<string, string> = {
  // landing orders
  landing_orders: "الأوردرات",
  "landing_orders.total": "إجمالي الأوردر",
  "landing_orders.status": "حالة الأوردر",
  "landing_orders.phone": "رقم موبايل العميل",
  // products
  "products.products": "المنتجات",
  "products.products.cost": "تكلفة المنتج",
  "products.products.shipping": "شحن المنتج",
  "products.products.return_cost": "تكلفة المرتجع",
  // campaigns
  "campaigns.campaigns.spend": "إنفاق الحملات",
  // a metric with no source at all
  "(مفيش)": "(مفيش)",
};

/**
 * A source path as the screen says it.
 *
 * The same table is sometimes written twice (`products.products.cost`), so the path is collapsed to
 * one table before the lookup. A path with no entry is still stripped of its dots and underscores:
 * an unknown source reads as words, never as `table.column`.
 */
export function inputLabel(input: string): string {
  const key = (input ?? "").trim();
  const exact = INPUT_LABELS[key];
  if (exact) return exact;

  const parts = key.split(".").map((part) => part.trim()).filter(Boolean);
  const collapsed = parts.length > 1 && parts[0] === parts[1] ? [parts[0], ...parts.slice(2)].join(".") : key;
  const known = INPUT_LABELS[collapsed];
  if (known) return known;

  return key.replace(/[._]+/g, " ").trim();
}

/** Every source the page can print, for the test that keeps the map complete. */
export const KNOWN_INPUTS = Object.keys(INPUT_LABELS);
