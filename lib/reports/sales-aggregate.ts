// صياغة رد تقرير المبيعات من نتيجة التجميع في القاعدة (`0341`).
//
// الفصل مقصود: القاعدة بتجمّع (صف واحد)، والملف ده بيحوّل الصف لشكل الشاشة — نقي، ومختبر، ومقارن
// بالمسار القديم على نفس الأرقام.
import { orderStateOf, paymentStateOf } from "@/lib/orders/parity";
import { netOfRefunds, type RevenueSum } from "@/lib/cod/revenue";

export type AggregateBucket = { key: string; label: string; orders: number; revenue: number; unpriced: number };

export type AggregateReport = {
  totals: {
    orders: number;
    lost: number;
    cancelled: number;
    returned: number;
    counted: number;
    revenue: number | null;
    unpriced: number;
    collected: number | null;
    collectedOrders: number;
    /** `0358`: عدد الأوردرات اللي حالتها دخل ومفيش `cod_collected` — بتتعدّ، مش بتتحسب صفر. */
    collectedUnknown?: number;
    /** `0359`: الصافي اللي الدالة حسبته بنفسها (بعد خصم المردود المسجّل في `payment_status`). */
    netCollected?: number;
    /** `0359`: المردود المسجّل اللي الدالة جمعته بنفسها (بدل ما الـroute يقرا `store_returns`). */
    refundedAmount?: number;
    /** `0359`: عدد أوردرات المردود اللي من غير مبلغ مسجّل — بتتعدّ، مش بتتحسب صفر. */
    refundedUnknown?: number;
    /** `0359`: «مستني رد مبلغ» من صفوف `store_returns` المفتوحة + أوردرات `refund_pending` بلا صف. */
    pendingRefunds?: { count: number; amount: number; unmeasured: number; withoutRow?: number } | null;
    shipping: number | null;
    shippingKnown: number;
  };
  byDay: AggregateBucket[];
  byStatus: AggregateBucket[];
  byPayment: AggregateBucket[];
  byGovernorate: AggregateBucket[];
  bySource: AggregateBucket[];
  byProduct: AggregateBucket[];
};

export type AggregateContext = {
  workspace: { id: string };
  workspaceSource: string;
  window: { fromDay: string; toDay: string };
  from: Date;
  until: Date;
  timeZone: string;
  refunds: (RevenueSum & { unmeasured?: number }) | null;
  productNames: Map<string, string>;
  /**
   * فلوس الأوردرات اللي `payment_status` بتاعها `refund_pending`/`refunded` — اللي تجميع القاعدة
   * (`0341`) مابيجمعهاش لأنه بيقف عند `paid`. `null` = مش مقاسة.
   */
  collectedAfterRefund?: number | null;
  /**
   * أوردرات حالتها «دخل» ومفيش `cod_collected` مكتوب: الرقم ناقص بعددهم. المسار القديم بيرجّعها في
   * `deliveredUnmeasured`، والمسار ده لازم يقول نفس الحاجة — وإلا الشاشة بتطبع رقم كامل وهو مش كامل.
   */
  collectedUnmeasured?: number;
  /**
   * `0359`: المبلغ اللي رجع فعلًا من الدالة. قراية الـroute (`store_returns` المفتوحة على نافذة الأوردر)
   * مش نفس الحاجة: على `qa.scale.0101b` الدالة قالت 894 والـroute قال 0 — فالسطر كان بيقول «مردود 0»
   * جنب صافي ناقص 894. رقم الدالة هو اللي بيتعرض.
   */
  refundedFromDb?: number | null;
  /**
   * الصافي اللي الدالة حسبته بنفسها (`0359`). القاعدة بتخصم المردود المسجّل في `payment_status` كمان،
   * وصفوف `store_returns` المفتوحة — حاجات الـroute مايشوفهاش. رقمين لنفس الحقيقة = واحد منهم غلط،
   * فلما القاعدة تقول رقمها، رقمها هو اللي بيتعرض.
   */
  netCollectedFromDb?: number | null;
  /** سطر «مستني رد مبلغ» — نفس الرقم اللي المسار القديم بيرجّعه. */
  pendingRefunds?: { count: number; amount: number; unmeasured: number; withoutRow?: number } | null;
};

/** نفس مفاتيح الرد اللي الشاشة بتقراها من المسار القديم — حرف بحرف. */
/** رقم من نتيجة JSON، والصفر بديل آمن للعدّادات بس — مش للفلوس. */
const num = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

export function reportFromAggregate(data: AggregateReport, context: AggregateContext) {
  const t = data.totals;
  const orders = num(t.orders);
  const lost = num(t.lost);
  const revenue = t.revenue === null || t.revenue === undefined ? null : Number(t.revenue);
  const paidCollected = t.collected === null || t.collected === undefined ? null : Number(t.collected);
  // المحصّل = اللي القاعدة جمعته (مدفوع) + فلوس اللي اتحصّل واترد. رقم ناقص في أي ناحية = مجهول، مش أقل.
  const afterRefund = context.collectedAfterRefund === undefined ? 0 : context.collectedAfterRefund;
  // ناحية مجهولة = المجموع مجهول. الكود كان بيرجّع الناحية التانية لوحدها لما `paidCollected` مجهول —
  // يعني «رقم ناقص» بيتطبع كأنه كامل، عكس اللي التعليق بيقوله. والقاعدة: مجموع مفيش = `null` مش صفر.
  const collected =
    paidCollected === null || afterRefund === null ? null : Math.round((paidCollected + afterRefund) * 100) / 100;
  const shipping = t.shipping === null || t.shipping === undefined ? null : Number(t.shipping);
  const priced = orders - lost - num(t.unpriced);

  const withLabels = (buckets: AggregateBucket[], label: (key: string) => string) =>
    (buckets ?? []).map((bucket) => ({ ...bucket, label: label(bucket.key) || bucket.label }));

  const byRevenue = (buckets: AggregateBucket[]) => [...buckets].sort((a, b) => b.revenue - a.revenue || b.orders - a.orders);

  return {
    ok: true as const,
    workspace: { id: context.workspace.id, source: context.workspaceSource },
    from: context.window.fromDay,
    to: context.window.toDay,
    window: { from: context.from.toISOString(), until: context.until.toISOString(), timeZone: context.timeZone },
    /** التجميع بيقرا كل الأوردرات في القاعدة، فمفيش سقف صفحات هنا. */
    scanned: orders,
    // التجميع في القاعدة بيقرا كل أوردرات الفترة، فالتغطية كاملة والرقمين متساويين.
    dbOrders: orders,
    capped: false,
    totals: {
      orders,
      counted: num(t.counted),
      lost,
      // ملغي ومرتجع بأسمائهم: جمعهم في رقم واحد كان بيسمّي ٩١ مرتجع «ملغي».
      cancelled: num(t.cancelled),
      returned: num(t.returned),
      lostRate: orders ? lost / orders : null,
      revenue,
      average: revenue !== null && priced > 0 ? Math.round((revenue / priced) * 100) / 100 : null,
      shipping,
      shippingOrders: num(t.shippingKnown),
      shippingMissing: num(t.counted) - num(t.shippingKnown),
      deliveredRevenue: collected,
      // نفس الحقل اللي المسار القديم بيرجّعه — الشاشة بتقرا واحد، ومش بتفرّق بين المسارين.
      deliveredUnmeasured: num(context.collectedUnmeasured),
      refunded:
        context.refundedFromDb !== undefined
          ? context.refundedFromDb
          : context.refunds === null
            ? null
            : context.refunds.value,
      refundUnmeasured: num(context.refunds?.unmeasured),
      // `netOfRefunds` بتاخد مردود رقمي؛ مردود مجهول (`null`) بيخلّي الصافي مجهول زي المسار القديم.
      // والقاعدة لما تقول صافيها (`0359`) هو اللي بيتعرض — مش حساب تاني من نفس الأرقام.
      netCollected:
        context.netCollectedFromDb !== undefined
          ? context.netCollectedFromDb
          : context.refunds === null || context.refunds.value === null
            ? null
            : netOfRefunds(collected, context.refunds.value),
      refundsUnknown: context.refunds === null,
      // السطر اللي بيقول «فلوس جاية»: من غير الحقل ده الشاشة مكانتش بتعرف تعرضه في مسار التجميع.
      pendingRefunds: context.pendingRefunds ?? null,
    },
    days: [...(data.byDay ?? [])].sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0)),
    governorates: byRevenue(withLabels(data.byGovernorate ?? [], () => "")),
    statuses: withLabels(data.byStatus ?? [], (key) => orderStateOf(key).label).sort((a, b) => b.orders - a.orders),
    payments: withLabels(data.byPayment ?? [], (key) => paymentStateOf(key).label).sort((a, b) => b.orders - a.orders),
    sources: byRevenue(data.bySource ?? []).slice(0, 12),
    products: byRevenue(withLabels(data.byProduct ?? [], (key) => context.productNames.get(key) ?? "")).slice(0, 20),
  };
}
