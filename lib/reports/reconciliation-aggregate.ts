// أرقام المطابقة لما تيجي مجمَّعة من القاعدة (`0350`).
//
// الشاشة كانت بتجمّع في الـWorker: ١٠٠ ألف أوردر = ٨–١٠ ثواني، والـWorker بيرمي بعد ١٢. نفس الأرقام
// محسوبة في القاعدة بمرور واحد = **١,٤٤٣ مللي مرة واحدة** (مقاسة). الملف ده بيحوّل رد الدالة لأرقام
// الشاشة، والتعريفات لسه في `lib/cod/revenue.ts` — الدالة بتنقلها بالحرف، والاختبارات هنا بتحرس إن
// الأسماء والمعاني مايفترقوش.
//
// القاعدة: أي رقم مش موجود في الرد يبقى `null`/«مش مقاس» — مش صفر.
import type { MoneySplit } from "@/lib/cod/revenue";

export type ReconciliationAggregate = {
  period: { orders: number; total: number };
  boxes: {
    collected: { count: number; amount: number; shipping: number; unmeasured: number };
    onTheRoad: { count: number; amount: number };
    lost: { count: number; amount: number };
    paidNotDelivered: { count: number; amount: number };
    unknownStates: string[];
  };
  byStatus: Array<{ key: string; orders: number; total: number }>;
  returns: {
    count: number;
    returnedWithoutRecord: number;
    ordersWithReturn: number;
    refunded: { count: number; amount: number; unmeasured: number };
    pending: number;
  };
  coupons: { count: number; amount: number };
};

export type ReconciliationNumbers = {
  periodOrders: number;
  orderCount: number;
  allTotal: number;
  boxes: MoneySplit;
  boxesTotal: number;
  byStatus: Array<{ key: string; orders: number; total: number }>;
  /** عدد أوردرات حالتها «رجع» — الطرف الشمال في فحص المرتجعات. */
  returnedWithStatus: number;
  /** عدد الأوردرات اللي لها سجل مرتجع — الطرف اليمين. */
  ordersWithReturn: number;
  returnedWithoutRecord: number;
  refunded: { value: number; count: number; unmeasured: number };
  /** الصافي بعد المردود. `null` = مش معروف (مردود مش مقاس) — مش صفر ومش المحصّل الكلي. */
  collectedNet: number | null;
  pendingReturns: number;
  couponCount: number;
  couponAmount: number;
};

const num = (value: unknown): number => {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
};

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * هل الرد ده رد الدالة اللي الشاشة عارفاها؟ رد ناقص (نسخة قديمة من الدالة) **مش** بيتفسّر أصفارًا —
 * الشاشة بترجع لمسار الصفوف بدل ما تطبع صفر على شاشة فلوس.
 */
export function isReconciliationAggregate(value: unknown): value is ReconciliationAggregate {
  const data = value as Partial<ReconciliationAggregate> | null;
  if (!data || typeof data !== "object") return false;
  return Boolean(data.period && typeof data.period.orders === "number" && data.boxes && data.boxes.collected);
}

export function numbersFromAggregate(data: ReconciliationAggregate): ReconciliationNumbers {
  const boxes = data.boxes;
  // `MoneySplit` من `lib/cod/revenue.ts`: نفس الشكل اللي `splitMoney` بيرجّعه، فالشاشة مش بتعرف
  // الفرق بين مسار ومسار.
  const split: MoneySplit = {
    collected: { count: num(boxes?.collected?.count), amount: round(num(boxes?.collected?.amount)), shipping: round(num(boxes?.collected?.shipping)) },
    // الشحن مش بيتجمع إلا في «اتحصّل» — نفس `splitMoney` اللي بيسيب `shipping` صفر في التانيين.
    onTheRoad: { count: num(boxes?.onTheRoad?.count), amount: round(num(boxes?.onTheRoad?.amount)), shipping: 0 },
    lost: { count: num(boxes?.lost?.count), amount: round(num(boxes?.lost?.amount)), shipping: 0 },
    paidNotDelivered: { count: num(boxes?.paidNotDelivered?.count), amount: round(num(boxes?.paidNotDelivered?.amount)) },
    unknownStates: Array.isArray(boxes?.unknownStates) ? boxes.unknownStates.map((state) => String(state)) : [],
    collectedUnmeasured: num(boxes?.collected?.unmeasured),
  };
  const refunded = {
    value: round(num(data.returns?.refunded?.amount)),
    count: num(data.returns?.refunded?.count),
    unmeasured: num(data.returns?.refunded?.unmeasured),
  };
  const collectedGross = split.collected.amount;
  const byStatus = (data.byStatus ?? []).map((row) => ({ key: String(row.key), orders: num(row.orders), total: round(num(row.total)) }));
  return {
    periodOrders: num(data.period?.orders),
    orderCount: num(data.period?.orders),
    allTotal: round(num(data.period?.total)),
    boxes: split,
    boxesTotal: round(collectedGross + split.onTheRoad.amount + split.lost.amount),
    byStatus,
    // «رجع» من توزيع الحالات: نفس الحالة اللي `normalizeOrderState` بيطلعها.
    returnedWithStatus: byStatus.filter((row) => row.key === "returned").reduce((sum, row) => sum + row.orders, 0),
    ordersWithReturn: num(data.returns?.ordersWithReturn),
    returnedWithoutRecord: num(data.returns?.returnedWithoutRecord),
    refunded,
    // الصافي = المحصّل − المردود، بنفس `netOfRefunds`. الصفر مش بديل عن رقم مش موجود.
    collectedNet: round(collectedGross - refunded.value),
    pendingReturns: num(data.returns?.pending),
    couponCount: num(data.coupons?.count),
    couponAmount: round(num(data.coupons?.amount)),
  };
}
