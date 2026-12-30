// Every refusal a screen shows is a sentence, not a code.
//
// The API keeps its codes: they are precise, greppable and meant for logs. What reaches a merchant
// has to be a sentence in her own language, and the code she sees must be the last resort rather
// than the first thing shown. When an API sends a `message` of its own, that wins — unless it is
// the server talking to itself, which goes to the console instead of the screen.
import { humanError } from "./error-text";

const ARABIC: Record<string, string> = {
  template_missing: "الصفحة المصدر مش موجودة — جرّب تاني.",
  no_project: "مفيش مشروع في المساحة — اعمل مشروع الأول من شاشة «المشاريع».",
  no_workspace: "مفيش مساحة عمل مرتبطة بحسابك.",
  project_read_failed: "مقدرناش نقرا المشروع.",
  project_not_found: "المشروع مش موجود.",
  missing_name_or_price: "اسم المنتج والسعر مطلوبين.",
  bad_store_url: "لينك المتجر لازم يبدأ بـ http أو https.",
  insert_failed: "الصفحة ماتخزنتش — جرّب تاني.",
  not_authenticated: "محتاج تسجيل دخول.",
  brain_incomplete: "البراند برين ناقص حقول لازم تتكتب قبل بناء اللاندنج.",
  no_promise: "مفيش وعد كامبين في البرين.",
  no_model_key: "مفيش موديل متظبط، فمش هقدر أولّد النصوص.",
  provider_error: "موديل التوليد مش متظبط صح.",
  quota_exhausted: "حصة الموديل خلصت.",
  model_error: "الموديل رجّع خطأ.",
  unusable_answer: "الموديل مرجّعش شكل صالح.",
  gates_failed: "الصفحة فيها بوابات مرفوضة، فمتنشرتش.",
  source_not_found: "الصفحة المصدر مش موجودة.",
  source_incomplete: "الصفحة المصدر ناقصة بيانات.",
};

/** The sentence to show for a refusal, preferring the API's own message. */
export function sentence(code?: string | null, message?: string | null): string {
  const text = (message ?? "").trim();
  const key = (code ?? "").trim();
  const known = key ? ARABIC[key] : undefined;
  if (text && /[\u0600-\u06FF]/.test(text)) return text;
  // A message that is not written in Arabic is the server's own words: log it, show a sentence.
  if (text) return humanError(text, known ?? "حصل خطأ — جرّب تاني.");
  return known ?? "حصل خطأ — جرّب تاني.";
}
