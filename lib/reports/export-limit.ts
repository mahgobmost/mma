// الملف اللي مش هيطلع كامل مايتبعتش أصلاً.
//
// القياس: تصدير `/api/reports/sales` على ١٠٠ ألف أوردر بيرجّع **200** وبعده ٣٤,٠٠٠ صف (٣٢.٧ث) — القطع
// ميزانية وقت في الـWorker، مش سقف صفوف: ٨,٠٠٠ صف في ٦ث · ٢٤,٠٠٠ في ١٨ث · ٣٤,٠٠٠ في ٣٢.٧ث. والملف
// بيوصل من غير علامة نهاية، فالتاجر بيحسب على تلت داتاه وهو فاكرها كلها.
//
// فالقرار بيتاخد **قبل** ما أول بايت يتبعت: نعرف العدد، ولو أكبر من اللي الـWorker بيخلّصه، بنرفض
// بجملة تقول الرقم والحد واللي يعمله. الرفض الصريح أرحم من ملف ناقص بيسكت.
export const MAX_CSV_ROWS = 10000;

export type ExportDecision =
  | { kind: "stream"; total: number }
  | { kind: "refuse"; status: number; code: string; message: string };

export function exportDecision(input: { count: number | null; error: string | null; limit?: number }): ExportDecision {
  const limit = input.limit ?? MAX_CSV_ROWS;
  // عدّ فشل = مش عارفين الملف كامل ولا لأ. مش بنبعت ملف مجهول الطول.
  if (input.error || input.count === null || !Number.isFinite(input.count) || input.count < 0) {
    return {
      kind: "refuse",
      status: 503,
      code: "count_failed",
      message: "مقدرناش نعرف عدد الأوردرات في الفترة، فمش هنبعت ملف ممكن يكون ناقص. جرّب تاني.",
    };
  }
  if (input.count > limit) {
    return {
      kind: "refuse",
      status: 413,
      code: "export_too_large",
      message: `الفترة فيها ${input.count.toLocaleString("en-US")} أوردر — أكبر من ${limit.toLocaleString("en-US")} اللي بنصدّرهم في ملف واحد. قسّم الفترة على شهور، أو نزّل التقرير على الشاشة وأرقامه كلها.`,
    };
  }
  return { kind: "stream", total: input.count };
}
