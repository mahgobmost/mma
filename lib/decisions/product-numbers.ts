// The numbers of one product, not of the shop.
//
// The price ladder on `/decisions` was built from the **average** price and cost across the brand brain.
// A shop with a 100-pound item and a 1000-pound item got a ladder around 550 — a price nobody set, with
// a contribution nobody measured, presented as the product's own economics. An average is a fact about
// the catalogue; the ladder is a question about one product.
export type UnitNumbers = { price: number | null; cost: number | null; shipping: number | null; return_cost: number | null };

function number(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.replace(/[^\d.-]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** One row of the brand brain's `products` field, as the ladder needs it. */
export function productNumbers(row: Record<string, unknown> | null | undefined): UnitNumbers {
  return {
    price: number(row?.price),
    cost: number(row?.cost),
    shipping: number(row?.shipping),
    return_cost: number(row?.return_cost),
  };
}

/** A label a merchant recognises in a picker: the product's name, else its first field, else its place. */
export function productLabel(row: Record<string, unknown> | null | undefined, index: number): string {
  const name = typeof row?.name === "string" ? row.name.trim() : "";
  if (name) return name;
  const title = typeof row?.title === "string" ? row.title.trim() : "";
  if (title) return title;
  return `منتج ${index + 1}`;
}
