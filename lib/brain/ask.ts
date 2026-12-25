// The short list of fields only he can answer, with what each one unlocks.
//
// His rule: no field on this list that has no way around it, and every field says why it is
// asked and what depends on it. A suggestion is offered when the page already carries the
// evidence; it is an INFERENCE he confirms or edits, never a value written behind his back.

export type AskField = { field: string; why: string; unlocks: string };
export type Suggestion = { field: string; value: string; evidence: string } | null;

export const ESSENTIAL: AskField[] = [
  { field: "audience.persona", why: "مين العميل الأساسي بسلوكه ومعتقده؟", unlocks: "البوزيشنينج (١١) · الكوبي (١٧، ١٨) · الهوكات (١٩)" },
  { field: "audience.pains", why: "أكبر ٥ آلام مرتبة بالدليل؟", unlocks: "الكوبي (١٧، ١٨) · الأنجلز (١٩)" },
  { field: "audience.desires", why: "إيه الحصيلة اللي بيتمناها؟", unlocks: "الكوبي (١٧) · صفحة الهبوط (٢٠)" },
  { field: "audience.segments", why: "إيه الشرائح الأساسية والثانوية؟", unlocks: "الميديا (١٤) · تقسيم الجمهور" },
  { field: "competitors.competitors", why: "مين المنافسين وأسعارهم ورسائلهم؟", unlocks: "التموضع (١١) · العروض (١٢)" },
  { field: "strategy.positioning", why: "إيه التموضع اللي بيميزه عنهم؟", unlocks: "الرسائل (١١) · الكوبي (١٧، ١٨)" },
  { field: "strategy.unique_mechanism", why: "إيه الميكانيزم اللي بيعمل فرق؟", unlocks: "الرسائل (١١) · الإعلانات (١٩)" },
  { field: "market.search_intent", why: "الناس بتدور على إيه؟", unlocks: "البحث (٨) · الكلمات المفتاحية" },
  { field: "company.business_goals", why: "إيه أهداف البزنس بالأرقام للسنة الجاية؟", unlocks: "الميزانية (١٤) · أولويات المراحل" },
  { field: "offers.bundles", why: "إيه الباندلات وأسعارها الحقيقية في المتجر؟", unlocks: "العروض (١٢) · الكوبي (١٧)" },
];

export function suggestFor(field: string, brain: Record<string, string>): Suggestion {
  const pick = (key: string) => String(brain[key] ?? "").trim();
  if (field === "audience.persona") {
    const language = pick("audience.language");
    const trust = pick("audience.trust_signals");
    if (!language) return null;
    return {
      field,
      value: `عميل بيدور على ${pick("company.category") || "المنتج"} بسعر معلن، بيطمن لما يشوف: ${trust || "ضمان وشحن واضح"}. كلامه بيشبه: «${language.slice(0, 120)}»`,
      evidence: "من كلام صفحاته + إشارات الثقة المسجلة",
    };
  }
  if (field === "audience.pains") {
    const objections = pick("audience.objections");
    if (!objections) return null;
    return { field, value: `أسئلة بيوقف عندها قبل الشراء: ${objections.slice(0, 200)}`, evidence: "من الأسئلة الشائعة في صفحاته" };
  }
  if (field === "audience.desires") {
    const trust = pick("audience.trust_signals");
    if (!trust) return null;
    return { field, value: `يطمن إن اللي وصله زي اللي شافه: ${trust.slice(0, 160)}`, evidence: "من إشارات الثقة على صفحاته" };
  }
  if (field === "offers.bundles") {
    const offers = pick("offers.offers");
    if (!offers) return null;
    return { field, value: offers, evidence: "السعر المعلن على صفحته — الباندل نفسه محتاج تأكيد من المتجر" };
  }
  return null;
}

export function missingEssential(brain: Record<string, string>): AskField[] {
  return ESSENTIAL.filter((item) => !String(brain[item.field] ?? "").trim());
}
