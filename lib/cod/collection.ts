// The one number the money screens could not see: what the courier actually handed over.
//
// Every report in the product used to treat a delivered order as if its invoice had been collected in
// full. That is the best guess available when nobody wrote the real number down, and it is wrong on
// every order where the customer paid less at the door — a discount agreed on the phone, a shortfall,
// a partial refusal. `cod_collected` is the column that holds the real number; this file is the rule
// for what may be written into it, so the route and the screen cannot disagree about the limit.
//
// The cap is the order's own total: a collection larger than the invoice is not a collection, it is a
// typo, and it would make the drawer hold more money than the shop ever asked for.

import { isCollectedStatus } from "./revenue";
import { orderStateOf } from "../orders/parity";
import { roundMoney } from "../money/round";

export type CollectedCheck = { ok: true; amount: number } | { ok: false; code: string; message: string };

/**
 * The piastre, not the pound.
 *
 * The column was an integer when this file was written and the shop prices to the piastre: an order of
 * 744.75 was recorded as 745, and `refundRoom` took its cap from the rounded number, so a return could
 * hand back more than the courier ever collected. `0171_landing_orders_money_numeric.sql` widened the
 * money columns for exactly this, and one rounding function is the only rounding this file does.
 */
export function wholePounds(value: number): number {
  return roundMoney(value);
}

/**
 * May this amount be written as the collected cash for this order?
 *
 * `status` is the state the order will be in when the write lands, not the state it was read in: a
 * call that marks the parcel delivered and records the cash in the same move is one move.
 */
export function collectedInput(
  raw: unknown,
  order: { total: number | null; status: string | null | undefined },
): CollectedCheck {
  const status = String(order.status ?? "").trim();
  // «متسلّم» is the same state as `delivered`, and it is the same answer here: the definition of a
  // collected order lives in `revenue.ts` and this rule must not hold a second one.
  if (!isCollectedStatus(status)) {
    // الحالة بتتقال باسمها العربي اللي على الشاشة، مش بمفتاحها الإنجليزي: «حالته «shipped»» نص تقني
    // في وش التاجر، والرسالة كمان بتقول الخطوة اللي بعدها.
    const label = status ? orderStateOf(status).label : "مش معروفة";
    return {
      ok: false,
      code: "not_delivered",
      message: `المبلغ المحصّل بيتسجّل على أوردر متسلّم بس — الأوردر ده حالته «${label}». سجّل التحصيل بعد ما تحوّله لـ«تم التوصيل».`,
    };
  }

  // An empty box is «not recorded», not a collection of zero: `Number("")` is 0, and a zero here
  // would tell every report that a delivered parcel brought in nothing.
  const amount = typeof raw === "string" ? (raw.trim() === "" ? Number.NaN : Number(raw.trim())) : raw;
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    return { ok: false, code: "bad_amount", message: "المبلغ المحصّل لازم يكون رقم." };
  }
  if (amount < 0) {
    return { ok: false, code: "negative_amount", message: "المبلغ المحصّل مش بالسالب." };
  }
  if (order.total === null || !Number.isFinite(order.total)) {
    return {
      ok: false,
      code: "no_total",
      message: "الأوردر مش مسجّل ليه إجمالي، فمفيش حد أعلى أتأكد منه — سجّل إجمالي الأوردر الأول.",
    };
  }

  const collected = wholePounds(amount);
  const cap = wholePounds(order.total);
  if (collected > cap) {
    return {
      ok: false,
      code: "over_total",
      message: `المبلغ المحصّل ${collected} أكتر من إجمالي الأوردر ${cap}. الحد الأعلى هو الإجمالي.`,
    };
  }

  return { ok: true, amount: collected };
}

/** The amount a delivered order is assumed to have collected when nobody wrote the real one down. */
export function assumedCollected(total: number | null): number | null {
  return total === null || !Number.isFinite(total) ? null : wholePounds(total);
}

/**
 * What the payment flag says once the cash is written down.
 *
 * A delivered parcel whose cash the courier handed over is paid. The flag used to stay `unpaid` because
 * only `cod_collected` was written, and every list and filter that reads the flag then told the merchant
 * «في انتظار الدفع» about an order she had already been paid for. Zero collected is not a payment, and a
 * state the caller asked for explicitly always wins over this rule.
 */
export function paymentAfterCollection(
  amount: number,
  requested: string | null | undefined,
  current?: string | null,
): "paid" | null {
  if (requested) return null;
  // The cash is not the state. Recording a collection on an order whose money already went back read as
  // «تم الدفع» on every list and in the CSV, so the same order was collected and refunded in one report —
  // money counted twice. A refunded order stays refunded whatever is written in `cod_collected`.
  if ((current ?? "").trim() === "refunded") return null;
  return amount > 0 ? "paid" : null;
}
