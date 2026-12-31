// The shop's own catalogue, matched to the page a sync just repriced.
//
// The sync reads the live page and writes the new price into `landing_pages.body.facts.price` — and
// stops there. The shop sells from `store_products`, so after a successful run the landing page says
// 450 and the storefront says 400: the same product, two prices, and the customer is charged whichever
// screen she came from. The page is not the catalogue.
//
// A name is not an identity, so this only acts when the match is unambiguous. One row is the product;
// none or several is a question the route must not answer by guessing — it says so in its report.
export type Match<T> = { kind: "one"; row: T } | { kind: "none" } | { kind: "many"; count: number };

export function catalogMatch<T>(rows: T[] | null | undefined): Match<T> {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 1) return { kind: "one", row: list[0] as T };
  if (!list.length) return { kind: "none" };
  return { kind: "many", count: list.length };
}
