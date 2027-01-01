// تكلفة الشحن الفعلية: قراءة اللي التاجر كتبه، وردّه لرقم أو رفض مسمّى.
//
// الرقم ده هو اللي شركة الشحن خدته، مش اللي العميل دفعه. الفرق بينهم هو اللي بيخلي «الهامش» في تقرير
// الأرباح ربح حقيقي بدل رقم متفائل. عشان كده الفاضي معناه «مش مسجّل» (null) مش صفر، والصفر مقبول
// لأنه معناه «الشحن ببلاش علينا» — وهي معلومة، مش غياب معلومة.
export type ShippingCostInput = { ok: true; value: number | null } | { ok: false; message: string };

export function parseShippingCost(raw: unknown): ShippingCostInput {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  const text = typeof raw === "string" ? raw.trim() : String(raw).trim();
  if (text === "") return { ok: true, value: null };
  const cleaned = text.replace(/[٫,\s]/g, ".").replace(/[^\d.]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return { ok: false, message: "اكتب تكلفة الشحن بالجنيه والقرش — أرقام بس، زي 65 أو 65.50." };
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return { ok: false, message: "الرقم ده مش مفهوم — اكتبه تاني." };
  if (value > 100000) return { ok: false, message: "تكلفة الشحن أكبر من أي شحنة واقعية — راجع الرقم." };
  return { ok: true, value: Math.round(value * 100) / 100 };
}
