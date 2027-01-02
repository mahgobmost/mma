// «مش مسجّل» is not zero.
//
// Two report figures were built by adding `x ?? 0`: the delivery the shop collected, and the value of
// the shelf. A product with no cost, or an order with no shipping recorded, contributed nothing and the
// total read as if it were complete — the merchant compared it against the bank and could not find the
// difference, because the difference was never counted.
//
// The rule here: the number is the sum of what is known, and the report carries how much it covers and
// how much it could not. A figure that is partial says it is partial.
export function shippingTotals(rows: Array<{ shipping: number | null | undefined }>): {
  total: number;
  orders: number;
  missing: number;
} {
  let total = 0;
  let orders = 0;
  let missing = 0;
  for (const row of rows) {
    if (row.shipping === null || row.shipping === undefined) {
      missing += 1;
      continue;
    }
    total += Number(row.shipping);
    orders += 1;
  }
  return { total: Math.round(total * 100) / 100, orders, missing };
}

export function stockValue(
  rows: Array<{ value: number | null; missingCost: boolean; total: number | null }>,
): { value: number | null; valued: number; missingPieces: number } {
  const valued = rows.filter((row) => row.value !== null && !row.missingCost);
  const missing = rows.filter((row) => row.missingCost);
  return {
    // صفر-مقصود: الجمع على صفوف قيمتها معروفة بس (`valued`)، والسطر اللي فوقه بيرجّع null لو مفيش ولا واحد.
    value: valued.length ? Math.round(valued.reduce((sum, row) => sum + (row.value ?? 0), 0) * 100) / 100 : null,
    valued: valued.length,
    // In pieces, not in products: a merchant thinks about the shelf in units, and «٤٠ قطعة مش مسجّلة»
    // is a number she can act on.
    // صفر-مقصود: عدد القطع الناقصة (كمية)، مش مبلغ — والصفوف دي متعرّفة إنها ناقصة.
    missingPieces: missing.reduce((sum, row) => sum + (row.total ?? 0), 0),
  };
}
