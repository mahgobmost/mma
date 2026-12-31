// What a purchase order costs, when part of it was never priced.
//
// A line whose cost was not written is not a line that cost nothing. The old total added it as zero
// and printed a number that looked like the whole bill — the direction that makes a margin look
// better than it is. The priced part is still printed; the lines it could not include are counted
// beside it.

export type PricedLine = { quantity: number; unit_cost: number | null };

/** The priced part of the order, and how many lines it could not include. */
export function poTotal(lines: PricedLine[]): { total: number; missing: number } {
  let total = 0;
  let missing = 0;
  for (const line of lines) {
    const cost = line.unit_cost === null || line.unit_cost === undefined ? null : Number(line.unit_cost);
    if (cost === null || !Number.isFinite(cost)) {
      missing += 1;
      continue;
    }
    total += Number(line.quantity) * cost;
  }
  return { total: Math.round(total * 100) / 100, missing };
}

/** The same arithmetic said as one line: the money, and the lines it does not cover. */
export function poTotalLabel(lines: PricedLine[], format: (value: number) => string): string {
  const { total, missing } = poTotal(lines);
  if (missing === 0) return format(total);
  return `${format(total)} + ${missing} ${missing === 1 ? "سطر" : "سطور"} من غير تكلفة`;
}
