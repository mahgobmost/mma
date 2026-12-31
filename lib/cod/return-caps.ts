// What a return may take back — the money and the units, both capped by the order it belongs to.
//
// A return used to be a form the server trusted: whatever amount the client sent was stored, and
// whatever quantity it sent went back onto the shelf. A 5,000 refund on a 500 order was a row the
// database accepted, and a return of 40 units of an order that sold two added 38 units of stock that
// never existed. Neither is a typo the database can catch on its own: only the order knows what the
// customer paid and how many units went out, so the order is what the cap is computed from.
//
// Both caps are pure functions here rather than checks inside the route, so the rule can be tested
// without a database and the message can name the number that is actually available.

import { collectedAmountOf } from "./revenue";

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** What one order sold, line by line. Empty for an order that never recorded its lines. */
export type SoldLine = { productId: string | null; variantId: string | null; quantity: number };

/** A line on a return — the one being created, or one already recorded. */
export type ReturnLine = { productId?: string | null; variantId?: string | null; title?: string | null; quantity: number };

export type RefundRoom = {
  /** The most this order can give back in total: the cash it took, not its invoice when the two differ. */
  cap: number | null;
  /** What was already refunded against it. */
  refunded: number;
  /** What is left to give back. Null when the order never recorded a total, so nothing can be checked. */
  available: number | null;
};

/**
 * How much of this order's money can still be refunded.
 *
 * The cap is what the shop actually took for the order — the recorded collection when the courier
 * wrote one down, the invoice when nobody did — less what earlier returns already gave back. A refund
 * larger than the money that came in is not a refund, it is a loss dressed as one.
 */
export function refundRoom(
  order: { total: number | null; cod_collected?: number | null; status?: string | null },
  alreadyRefunded: number,
): RefundRoom {
  const cap = collectedAmountOf({
    status: String(order.status ?? ""),
    total: order.total,
    collected: order.cod_collected ?? null,
  });
  const refunded = Number.isFinite(alreadyRefunded) ? round2(alreadyRefunded) : 0;
  return {
    cap: cap === null ? null : round2(cap),
    refunded,
    available: cap === null ? null : Math.max(0, round2(cap - refunded)),
  };
}

/** The refusal for an amount that is not a refund this order can pay. Null when it is fine. */
export function amountProblem(amount: number, room: RefundRoom): { code: string; message: string } | null {
  if (!Number.isFinite(amount) || amount < 0) {
    return { code: "bad_amount", message: "مبلغ الرد لازم يكون رقم مش بالسالب." };
  }
  if (room.available === null) {
    return {
      code: "no_total",
      message: "الأوردر مش مسجّل ليه إجمالي، فمفيش حد أعلى أتأكد منه — سجّل إجمالي الأوردر الأول.",
    };
  }
  if (round2(amount) > room.available) {
    const already = room.refunded > 0 ? ` (اترد قبل كده ${room.refunded})` : "";
    return {
      code: "over_refund",
      message: `المبلغ ${round2(amount)} أكتر من اللي متاح للرد على الأوردر ده: ${room.available}${already}. الأوردر إجماليه ${room.cap}.`,
    };
  }
  return null;
}

function sumBy(lines: Array<{ quantity: number }>): number {
  return lines.reduce((total, line) => total + (Number.isFinite(line.quantity) ? line.quantity : 0), 0);
}

/**
 * Can these units come back?
 *
 * Two ceilings, both from the order's own rows: the order's total units (everything on it, whatever
 * the product), and each product's own units when the order names one. What earlier returns already
 * took is subtracted first, so two partial returns cannot add up to more than what was sold.
 */
export function quantityProblem(input: {
  lines: ReturnLine[];
  sold: SoldLine[];
  alreadyReturned: ReturnLine[];
}): { code: string; message: string } | null {
  const soldTotal = sumBy(input.sold);
  const returnedTotal = sumBy(input.alreadyReturned);
  const askedTotal = sumBy(input.lines);

  if (askedTotal <= 0) return { code: "no_quantity", message: "زوّد صنف واحد على الأقل بكمية." };
  if (soldTotal > 0 && returnedTotal + askedTotal > soldTotal) {
    const left = Math.max(0, soldTotal - returnedTotal);
    return {
      code: "over_quantity",
      message: `الكمية المرتجعة ${returnedTotal + askedTotal} أكبر من اللي الأوردر فيه (${soldTotal}). اترجع ${returnedTotal} قبل كده، فالباقي ${left}.`,
    };
  }

  const products = [...new Set(input.lines.map((line) => line.productId).filter((id): id is string => Boolean(id)))];
  for (const productId of products) {
    const soldHere = sumBy(input.sold.filter((line) => line.productId === productId));
    // A product the order never named has no ceiling of its own; the order's total above is the
    // ceiling that applies to it, and it has already been checked.
    if (soldHere === 0) continue;
    const returnedHere = sumBy(input.alreadyReturned.filter((line) => line.productId === productId));
    const askedHere = sumBy(input.lines.filter((line) => line.productId === productId));
    if (returnedHere + askedHere > soldHere) {
      const title = String(input.lines.find((line) => line.productId === productId)?.title ?? "").trim();
      const left = Math.max(0, soldHere - returnedHere);
      return {
        code: "over_product_quantity",
        message: `${title ? `«${title}»: ` : ""}الأوردر فيه ${soldHere}، واتنزل ${returnedHere} في مرتجع قبل كده — الباقي ${left}.`,
      };
    }
  }

  return null;
}

/** The units one order sold, from its own line rows, falling back to the single-product columns. */
export function soldLines(
  itemRows: Array<{ product_id: string | null; variant_id: string | null; qty: number }>,
  order: { product_id?: string | null; variant_id?: string | null; quantity?: number | null },
): SoldLine[] {
  if (itemRows.length > 0) {
    return itemRows.map((row) => ({ productId: row.product_id, variantId: row.variant_id, quantity: row.qty }));
  }
  // An order written before the line table: it names one product and one quantity. A row that never
  // recorded a quantity still sold at least one unit — an order with nothing on it is not an order.
  return [
    {
      productId: order.product_id ?? null,
      variantId: order.variant_id ?? null,
      quantity: typeof order.quantity === "number" && order.quantity > 0 ? Math.floor(order.quantity) : 1,
    },
  ];
}
