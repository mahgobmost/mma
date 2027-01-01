// رقم واحد بيتحقق منه في مكان واحد.
//
// التحقق من الأرقام السالبة كان موجود في `/org` («الميزانية لازم رقم صفر أو أكبر») ومش موجود في
// `/orders/[id]/edit` — وده أخطر من غيابه، لأن اللي بيبني بيفترضه موجود. القاعدة هنا: كل حقل رقمي بياخد
// تعريف مدى واحد من `RULES`، والشاشة والسيرفر بيسألوا نفس الدالة.

export type NumberRule = {
  key: string;
  /** الاسم اللي بيتقال للمستخدم */
  label: string;
  min: number;
  max: number;
  integer?: boolean;
  /**
   * الرقم لازم يكون أكبر من صفر، مش صفر أو أكتر.
   *
   * كان `min: 0` والسيرفر بيسأل بعدها `value <= 0` بنفسه — قاعدتين لرقم واحد، والاتنين بيفترقوا
   * أول ما حد يغيّر واحدة منهم. دلوقتي الشاشة والراوت بيسألوا نفس الدالة ونفس الرسالة.
   */
  positive?: boolean;
  /** رسالة الحد الأدنى لما تحتاج صيغة خاصة (سعر > صفر مثلًا) */
  minMessage?: string;
};

export const RULES: Record<string, NumberRule> = {
  "order.quantity": { key: "order.quantity", label: "الكمية", min: 1, max: 999, integer: true, minMessage: "الكمية عدد صحيح من ١ لـ٩٩٩" },
  "order.unit_price": { key: "order.unit_price", label: "سعر الوحدة", min: 0, max: 1_000_000, positive: true, minMessage: "سعر الوحدة لازم أكبر من صفر." },
  "order.shipping": { key: "order.shipping", label: "الشحن", min: 0, max: 1_000_000 },
  "order.discount": { key: "order.discount", label: "الخصم", min: 0, max: 1_000_000 },
  "order.collected": { key: "order.collected", label: "المبلغ المحصّل", min: 0, max: 1_000_000 },
  "stock.quantity": { key: "stock.quantity", label: "المخزون", min: 0, max: 1_000_000, integer: true },
  "return.quantity": { key: "return.quantity", label: "الكمية", min: 1, max: 999, integer: true, minMessage: "الكمية عدد صحيح من ١ لـ٩٩٩" },
  "experiment.count": { key: "experiment.count", label: "العدد", min: 0, max: 100_000_000, integer: true },
  "theme.size": { key: "theme.size", label: "المقاس", min: 0, max: 1_000_000 },
  "org.token_budget": { key: "org.token_budget", label: "الميزانية", min: 0, max: 1_000_000_000, minMessage: "الميزانية لازم رقم صفر أو أكبر" },
  "org.token_usage": { key: "org.token_usage", label: "الاستهلاك", min: 0, max: 1_000_000_000, minMessage: "الاستهلاك لازم رقم صفر أو أكبر" },
};

export type RangeResult = { ok: true; value: number } | { ok: false; message: string };

/** الرقم اللي المستخدم كتبه — عربي أو فيه فاصلة — أو رسالة بتقول المدى. */
export function checkNumber(rule: NumberRule | string, raw: unknown): RangeResult {
  const spec = typeof rule === "string" ? RULES[rule] : rule;
  if (!spec) return { ok: false, message: "مدى الحقل مش معرّف" };
  const text = typeof raw === "number" ? String(raw) : String(raw ?? "").trim();
  if (!text) return { ok: false, message: `${spec.label} مطلوب` };
  const ascii = text
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/,/g, "");
  const value = Number(ascii);
  if (!Number.isFinite(value)) return { ok: false, message: `${spec.label} لازم رقم` };
  if (spec.integer && !Number.isInteger(value)) return { ok: false, message: `${spec.label} لازم عدد صحيح` };
  if (value < spec.min) return { ok: false, message: spec.minMessage ?? `${spec.label} لازم ${spec.min} أو أكتر` };
  if (spec.positive && value <= 0) return { ok: false, message: spec.minMessage ?? `${spec.label} لازم أكبر من صفر` };
  if (value > spec.max) return { ok: false, message: `${spec.label} أقصى حاجة ${spec.max}` };
  return { ok: true, value };
}

export function minOf(key: string): number {
  return RULES[key]?.min ?? 0;
}

export function maxOf(key: string): number {
  return RULES[key]?.max ?? 0;
}
