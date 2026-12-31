// What a purchase order costs, when part of it was never priced.
//
// A line whose cost was not written is not a line that cost nothing. The old total added it as zero
// and printed a number that looked like the whole bill — the direction that makes a margin look
// better than it is. The priced part is still printed; the lines it could not include are counted
// beside it.


import { roundMoney } from "@/lib/money/round";
export type PricedLine = { quantity: number; unit_cost: number | null };

/**
 * The priced part of the order, how many lines it could not include, and how many are simply wrong.
 *
 * A negative quantity or a negative price is not a discount — it is a typo, and multiplying it out
 * printed «-600 ج.م» in a money column. A wrong line stops the arithmetic and says so; it is not a
 * number to show.
 */
export function poTotal(lines: PricedLine[]): { total: number; missing: number; invalid: number } {
  let total = 0;
  let missing = 0;
  let invalid = 0;
  for (const line of lines) {
    const cost = line.unit_cost === null || line.unit_cost === undefined ? null : Number(line.unit_cost);
    const quantity = Number(line.quantity);
    if (cost === null || !Number.isFinite(cost) || !Number.isFinite(quantity) || quantity < 0 || cost < 0) {
      if (cost === null || !Number.isFinite(cost)) missing += 1;
      else invalid += 1;
      continue;
    }
    total += quantity * cost;
  }
  return { total: roundMoney(total), missing, invalid };
}

/** The same arithmetic said as one line: the money, and the lines it does not cover. */
export function poTotalLabel(lines: PricedLine[], format: (value: number) => string): string {
  const { total, missing, invalid } = poTotal(lines);
  if (invalid > 0) return "فيه قيمة غلط — صحّحها الأول";
  if (missing === 0) return format(total);
  return `${format(total)} + ${missing} ${missing === 1 ? "سطر" : "سطور"} من غير تكلفة`;
}
