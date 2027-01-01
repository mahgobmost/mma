// الرن على براند برين ناقص مش مخرج ضعيف — مدخل غلط.
//
// اتقاس على الحي: المشروع اللي بيتشغّل عليه فيه **٣ حقول من ٩٦**، والوكيل بيولّد ٢٠ مرحلة من التلاتة —
// فالمخرج ضعيف، والبوابات بعد كده (quality_gate، self_score_floor) بتقيس ضعف المدخل كأنه ضعف موديل،
// والرن بيلف: ٤ → ٧ → ٩ → ١٠ → ٩ → ٨ مراحل وبعدين يقف. الرفض قبل البدء أنفع من تسع مراحل وموت.
//
// القاعدة هنا مرة واحدة عشان تتقاس وتتظبط من مكان واحد.
export const BRAIN_MIN_RATIO = 0.25;

export type BrainReadiness =
  | { ok: true; filled: number; total: number }
  | { ok: false; code: "brain_empty" | "brain_too_thin"; message: string; filled: number; total: number; missing: number };

/**
 * `total` هو عدد الحقول المعروفة للمشروع (`brand_brain_field_defs`)، و`filled` هو اللي منها مليان فعلًا.
 * مش بنقارن بعدد الصفوف في البراند برين: صف بقيمة فاضية مش حقل مليان.
 */
export function brainReadiness(input: { filled: number; total: number; missingLabels?: string[]; minRatio?: number }): BrainReadiness {
  const filled = Math.max(0, Math.floor(input.filled));
  const total = Math.max(0, Math.floor(input.total));
  if (filled === 0) {
    return {
      ok: false,
      code: "brain_empty",
      filled,
      total,
      missing: total,
      message: "البراند برين فاضي — مفيش حاجة نبني عليها. املأ البراند برين الأول، والتشغيل بيقرا منه.",
    };
  }
  // قاعدة مش معروفة (total=0) مش بنرفضها: قاعدة قديمة أو بلا تعريفات مش ذنب المشروع.
  if (total === 0) return { ok: true, filled, total };
  const ratio = input.minRatio ?? BRAIN_MIN_RATIO;
  const needed = Math.max(1, Math.ceil(total * ratio));
  if (filled >= needed) return { ok: true, filled, total };
  const missing = total - filled;
  const sample = (input.missingLabels ?? []).filter(Boolean).slice(0, 4).join(" · ");
  return {
    ok: false,
    code: "brain_too_thin",
    filled,
    total,
    missing,
    message:
      `البراند برين فيه ${filled} من ${total} حقل — ناقص ${missing}.` +
      (sample ? ` أهم الناقص: ${sample}.` : "") +
      " تشغيل المراحل على مدخل ناقص بيرجّع مخرج ضعيف، والبوابات بعد كده بتقيس ضعف المدخل مش ضعف الشغل. كمّل الحقول من صفحة المشروع الأول.",
  };
}
