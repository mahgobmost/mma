// The columns the code writes that a migration had to add first.
//
// On the last night of the year the shop stopped selling: a route learned `channel` before the database
// did, `jsonb_populate_record` refused the whole row with Postgres 42703, and every order on every shop
// answered «السيستم مش قادر». The build, the types and 2,682 tests all passed — because none of them can
// see a database. This is the list that can.
//
// It is small and hand-kept on purpose: a column belongs here when the code writes it and a migration
// added it, so the day a deploy carries the write and not the migration, the probe says so by name.
export type RequiredColumn = { table: string; column: string; since: string; why: string };

export const REQUIRED_COLUMNS: RequiredColumn[] = [
  { table: "landing_orders", column: "channel", since: "0186", why: "which door the order came through — written by the store order route" },
  { table: "landing_orders", column: "quantity", since: "0095", why: "pieces, so an order of three is three" },
  { table: "landing_orders", column: "unit_price", since: "0095", why: "the unit price at the time of the order" },
  { table: "landing_orders", column: "fee", since: "courier fee", why: "the courier's cash fee, charged inside the total" },
  { table: "landing_orders", column: "shipping", since: "shipping split", why: "the shipping the customer was quoted" },
  { table: "landing_orders", column: "product_id", since: "stock trigger", why: "the product the stock trigger moves" },
  { table: "store_products", column: "stock", since: "0116", why: "the count a sale takes from" },
  { table: "store_products", column: "displayed_price", since: "displayed price", why: "the price the card shows" },
  { table: "store_products", column: "deleted_at", since: "0183", why: "a deleted product is not shown" },
  { table: "store_products", column: "collection", since: "collections", why: "the group a product sits in" },
];

/** What the probe found, against what the code needs: the missing ones, by table and name. */
export function missingColumns(present: Array<{ table_name?: string | null; column_name?: string | null }>): RequiredColumn[] {
  const has = new Set(present.map((row) => `${String(row.table_name ?? "")}.${String(row.column_name ?? "")}`));
  return REQUIRED_COLUMNS.filter((need) => !has.has(`${need.table}.${need.column}`));
}
