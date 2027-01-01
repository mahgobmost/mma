// السلسلة اللي بتكمّل على مدخلات ناقصة بتنتج كلام، مش شغل.
//
// `agent_8` كتب بالحرف إنه محتاج الفئة والبلد والمنافسين قبل أي شغل، والسلسلة كملت ٣ مراحل وبنَت تموضع
// واستراتيجية على ولا حاجة. البوابة هنا: لو مرحلة رجّعت في `missing_information` حقل من الحقول الأساسية
// اللي التشغيل بيقوم عليها، **التشغيل يقف ويطلبها** بدل ما يكمّل. الحقل اللي البراند برين فيه قيمة مش
// ناقص، حتى لو المرحلة قالت إنها محتاجاه (يعني المرحلة ماقرأتهوش — دي مشكلة تانية، مش بوابة).
import { REQUIRED_FIELDS } from "../brand/required-fields";

export type NeededField = { field: string; label: string };

// نفس الحقل بيتقال بأكتر من كلمة — «الفئة» و«المجال» حاجة واحدة، والموديل بيكتب اللي يعجبه.
const SYNONYMS: Record<string, string[]> = {
  "company.brand_name": ["اسم البراند", "اسم المتجر", "اسم المشروع"],
  "company.country": ["البلد", "الدولة", "السوق الجغرافي"],
  "company.category": ["المجال", "الفئة", "الكاتيجوري", "نوع المنتج"],
  "company.website": ["الموقع", "الويب سايت", "الدومين"],
  "company.social": ["السوشيال", "حسابات التواصل", "إنستجرام", "فيسبوك"],
  "company.business_model": ["نموذج العمل", "موديل البيزنس"],
  "company.market_type": ["نوع السوق", "B2B", "B2C"],
  "products.products": ["المنتجات", "المنتج"],
  "offers.offers": ["العروض", "العرض"],
  "offers.bundles": ["الباكدجات", "الباقات", "البندل"],
  "offers.guarantees": ["الضمانات", "الضمان", "سياسة الاسترجاع"],
  "market.payment_reality": ["واقع الدفع", "الدفع عند الاستلام", "طرق الدفع"],
  "market.logistics_reality": ["واقع الشحن", "الشحن", "التوصيل"],
  "audience.persona": ["البيرسونا", "الجمهور", "الشخصية المستهدفة"],
  "messaging.banned_words": ["الكلمات الممنوعة", "كلمات ممنوعة", "الممنوعات"],
  "messaging.voice_guardrails": ["قواعد الصوت", "الguardrails", "قواعد الكتابة"],
  "audience.language": ["لغة الجمهور", "اللغة", "لغة النص"],
};

const norm = (text: string): string => text.replace(/[\u0640\u064B-\u0652]/g, "").replace(/\s+/g, " ").trim();

/**
 * الحقول الأساسية اللي المرحلة قالت إنها ناقصة فعلًا.
 *
 * المطابقة باسم الحقل (`company.category`) أو بلabel العربي («المجال»). والمقارنة بتشيل التشكيل والتطويل
 * لأن نص الموديل بيختلف فيهم.
 */
export function blockingMissing(missing: unknown, filled: Iterable<string>): NeededField[] {
  const said = (Array.isArray(missing) ? missing : [missing])
    .map((item) => (typeof item === "string" ? norm(item) : item && typeof item === "object" ? norm(JSON.stringify(item)) : ""))
    .filter(Boolean)
    .join(" | ");
  if (!said) return [];
  const have = new Set(filled);
  return REQUIRED_FIELDS.filter((need) => {
    if (have.has(need.field)) return false;
    const words = [norm(need.label), ...(SYNONYMS[need.field] ?? []).map(norm)];
    return said.includes(need.field) || words.some((word) => word.length > 2 && said.includes(word));
  }).map((need) => ({ field: need.field, label: need.label }));
}
