// تجميع صفوف التقرير: الأوردر + سطوره + تكاليف منتجاته + مردوداته → سطر ربح واحد.
//
// الفصل ده مقصود: `lib/reports/profit.ts` بيعمل الحسبة، والملف ده بيحوّل صفوف الداتابيز لمدخلاتها.
// يعني الاختبار بيغطي «الأوردر ده تكلفته كام» من غير شبكة ولا قاعدة بيانات، والراوت يبقى سلك.
//
// قاعدتان مهمّتان:
//   1. سطر منتج مش مسعّر بيخلّي تكلفة الأوردر **مش معروفة**، مش ناقصة. جمع السطور اللي عرفناها ونسيان
//      الباقي بيدي تكلفة أقل من الحقيقة — وهامش أعلى من الحقيقة.
//   2. أوردر من غير سطور (الأوردرات القديمة قبل ما السطور تتكتب) تكلفته مش معروفة كمان، والتقرير
//      بيعدّها ويسمّيها بدل ما يحسبها صفر.

import { collectedAmountOf, type RevenueOrder } from "../cod/revenue";
import type { ProfitOrder } from "./profit";

export type RawOrder = {
  id: string;
  /** متاح في القراية (orderColumns بتجيبه) ومستخدم كمفتاح الصفحة في keyset. */
  created_at?: string;
  status: string;
  total: number | null;
  /** الفلوس اتحصّلت ولا لأ — «اتحصّل» بيتقرا من الدفع، مش من حالة الشحنة (`lib/cod/revenue.ts`). */
  payment_status?: string | null;
  cod_collected?: number | null;
  shipping: number | null;
  /** العمولة المسجّلة على الأوردر وقت التحصيل (`landing_orders.fee`)، لو اتسجلت. */
  cod_fee?: number | null;
  /** تكلفة الشحن الفعلية (0336). مش موجودة على أوردرات قبل الميجريشن، وساعتها `undefined`. */
  shipping_cost?: number | null;
};

export type RawLine = {
  order_id: string;
  product_id: string | null;
  variant_id: string | null;
  qty: number | null;
};

export type RawRefund = { order_id: string; amount: number | null };

/** product id → تكلفة المنتج، وvariant id → تكلفة الخيار. `null` = الصف موجود والتكلفة مش مسجّلة. */
export type CostBook = {
  products: Map<string, number | null>;
  variants: Map<string, number | null>;
};

export type ProfitData = {
  orders: ProfitOrder[];
  /** أوردرات اتشالت من التكلفة ليه — بالعدد، للجملة اللي تحت الجدول. */
  coverage: { withLines: number; withoutLines: number; linesWithoutCost: number };
};

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * تكلفة منتجات الأوردر: مجموع كمية × تكلفة خياره أو منتجه.
 *
 * بترجّع `{ cost: null, missingLine: true }` لو أي سطر مش مسعّر — لأن التكلفة الناقصة بتطلّع هامش
 * أعلى من الحقيقة، وده أخطر من «مش مقاس».
 */
export function lineCost(lines: RawLine[], costs: CostBook): { cost: number | null; priced: number; unpriced: number } {
  let total = 0;
  let priced = 0;
  let unpriced = 0;
  for (const line of lines) {
    const qty = typeof line.qty === "number" && Number.isFinite(line.qty) && line.qty > 0 ? line.qty : null;
    const fromVariant = line.variant_id ? costs.variants.get(line.variant_id) ?? null : undefined;
    const fromProduct = line.product_id ? costs.products.get(line.product_id) ?? null : undefined;
    // تكلفة الخيار أولًا (نفس منتج بس مقاس مختلف بيكلف أكتر)، وبعدها تكلفة المنتج.
    const unit = typeof fromVariant === "number" ? fromVariant : typeof fromProduct === "number" ? fromProduct : null;
    if (qty === null || unit === null) {
      unpriced += 1;
      continue;
    }
    total += qty * unit;
    priced += 1;
  }
  return { cost: unpriced > 0 || priced === 0 ? null : round(total), priced, unpriced };
}

export function buildProfitOrders(orders: RawOrder[], lines: RawLine[], refunds: RawRefund[], costs: CostBook): ProfitData {
  const byOrder = new Map<string, RawLine[]>();
  for (const line of lines) {
    const list = byOrder.get(line.order_id) ?? [];
    list.push(line);
    byOrder.set(line.order_id, list);
  }
  const refundedByOrder = new Map<string, number>();
  // مردود بمبلغ مش مسجّل مايتخطاش في السكوت: تخطّيه معناه إن صافي المحصّل أعلى من الحقيقة، والهامش
  // بيتحسب على فلوس مارجعتش. الأوردر ده بيتعلّم إن مردوده مش معروف.
  const refundUnknown = new Set<string>();
  for (const refund of refunds) {
    if (typeof refund.amount !== "number" || !Number.isFinite(refund.amount)) {
      refundUnknown.add(refund.order_id);
      continue;
    }
    refundedByOrder.set(refund.order_id, round((refundedByOrder.get(refund.order_id) ?? 0) + refund.amount));
  }

  let withLines = 0;
  let withoutLines = 0;
  let linesWithoutCost = 0;
  const built: ProfitOrder[] = orders.map((order) => {
    const own = byOrder.get(order.id) ?? [];
    const gross = collectedAmountOf({
      status: order.status,
      total: order.total ?? null,
      payment_status: order.payment_status ?? null,
      collected: order.cod_collected ?? null,
    } as RevenueOrder);
    const refunded = refundedByOrder.get(order.id) ?? 0;
    // الصافي: المحصّل ناقص المردود. لو الأوردر ماتحصّلش، `null` بيفضل `null`.
    const refundUnknownHere = refundUnknown.has(order.id);
    const collected = gross === null || refundUnknownHere ? null : round(gross - refunded);

    let cost: number | null = null;
    if (own.length === 0) {
      withoutLines += 1;
    } else {
      withLines += 1;
      const priced = lineCost(own, costs);
      cost = priced.cost;
      linesWithoutCost += priced.unpriced;
    }

    return {
      order_id: order.id,
      collected,
      collectedGross: gross,
      collectedNote: refundUnknownHere ? "مبلغ المردود مش مسجّل" : null,
      cost,
      shipping: typeof order.shipping === "number" && Number.isFinite(order.shipping) ? order.shipping : null,
      carrierCost: typeof order.shipping_cost === "number" && Number.isFinite(order.shipping_cost) ? order.shipping_cost : null,
      recordedFee: typeof order.cod_fee === "number" && Number.isFinite(order.cod_fee) ? order.cod_fee : null,
    };
  });

  return { orders: built, coverage: { withLines, withoutLines, linesWithoutCost } };
}
