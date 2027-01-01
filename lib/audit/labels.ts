// السجل بيتقرا بالعربي، وبالفلوس.
//
// `cod_collected` في عمود اسمه «اتغير» مش سجل؛ ده اسم عمود قاعدة. اللي بيسأل «مين حصّل كام وإمتى»
// محتاج «المبلغ المحصّل: 100.49 → 75.49 ج.م». الأسماء هنا، والفلوس بتتنسّق من `egp`.
export const ACTION_LABELS: Record<string, string> = {
  insert: "إنشاء",
  update: "تعديل",
  delete: "حذف",
};

export const FIELD_LABELS: Record<string, string> = {
  cod_collected: "المبلغ المحصّل",
  total: "الإجمالي",
  shipping: "الشحن",
  fee: "رسوم التحصيل",
  discount: "الخصم",
  unit_price: "سعر الوحدة",
  quantity: "الكمية",
  qty: "الكمية",
  price: "السعر",
  sale_price: "سعر العرض",
  displayed_price: "السعر المعروض",
  cost: "التكلفة",
  payment_status: "حالة الدفع",
  status: "الحالة",
  paid_at: "وقت التحصيل",
  delivered_at: "وقت التسليم",
  cancelled_at: "وقت الإلغاء",
  archived_at: "وقت الأرشفة",
  free_over: "حد الشحن المجاني",
  cod_fee: "رسوم التحصيل",
  rate: "سعر الشحن",
  role: "الدور",
  email: "الإيميل",
  phone: "الموبايل",
  name: "الاسم",
  address: "العنوان",
  governorate: "المحافظة",
  bundle: "الطلب",
  coupon_code: "كود الخصم",
  uses_count: "عدد الاستخدام",
  stock: "المخزون",
  active: "متاح",
  body_len: "طول النص",
};

/** الحقول اللي قيمتها فلوس — بتتعرض بالعملة، مش رقم خام. */
export const MONEY_FIELDS = new Set([
  "cod_collected",
  "total",
  "shipping",
  "fee",
  "discount",
  "unit_price",
  "price",
  "sale_price",
  "displayed_price",
  "cost",
  "free_over",
  "cod_fee",
  "rate",
]);

export function fieldLabel(key: string): string {
  return FIELD_LABELS[key] ?? key;
}

export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

/** الحقول اللي اتغيّرت فعلًا بين قبل وبعد. */
export function changedKeys(before: Record<string, unknown> | null, after: Record<string, unknown> | null): string[] {
  const keys = new Set([...(before ? Object.keys(before) : []), ...(after ? Object.keys(after) : [])]);
  return [...keys].filter((key) => JSON.stringify(before?.[key] ?? null) !== JSON.stringify(after?.[key] ?? null));
}

/** القيمة كما يقراها التاجر: فلوس بالعملة، ونص زي ما هو، وغياب = «—». */
export function readableValue(key: string, value: unknown, formatMoney: (amount: number) => string): string {
  if (value === null || value === undefined || value === "") return "—";
  if (MONEY_FIELDS.has(key)) {
    const amount = typeof value === "number" ? value : Number(value);
    if (Number.isFinite(amount)) return formatMoney(amount);
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
