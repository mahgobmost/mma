// The fourteen fields the owner approved as the minimum for a run.
//
// They are not a guess: they are the rows of `docs/brand/xt-stores-fields.md` that carry a
// value, a tag and a source (٢٨–٢٩ نوفمبر ٢٠٢٦). A run started on fewer than these writes
// from an empty brain, and every number in its output is invented — which the owner refuses.
// So the run screen names them, and refuses to start while the brain is empty.
export const REQUIRED_FIELDS = [
  { field: "company.brand_name", why: "من غير اسم البراند مفيش رسالة تتكتب باسمه", label: "اسم البراند" },
  { field: "company.country", why: "البلد بيحدد السوق والمنافسين والأسعار", label: "البلد" },
  { field: "company.category", why: "المجال بيحدد مين المنافس وإيه اللي بيتميز بيه", label: "المجال" },
  { field: "company.website", why: "الموقع بيدي مادة حقيقية للبحث بدل التخمين", label: "الموقع" },
  { field: "company.social", why: "السوشيال بيوري القنوات اللي فيها جمهور فعلًا", label: "السوشيال" },
  { field: "company.business_model", why: "نموذج العمل بيحدد شكل العرض والسعر", label: "نموذج العمل" },
  { field: "company.market_type", why: "نوع السوق بيغيّر طريقة الكتابة والجمهور", label: "نوع السوق" },
  { field: "products.products", why: "المنتج هو أساس أي إعلان أو صفحة", label: "المنتجات" },
  { field: "offers.offers", why: "العرض هو اللي بيحرّك القرار مش المنتج لوحده", label: "العروض" },
  { field: "offers.bundles", why: "الباكدج بيرفع قيمة الأوردر وبيقلل تكلفة الشحن", label: "الباكدجات" },
  { field: "offers.guarantees", why: "الضمان بيقلل الخوف وبيزوّد التحويل", label: "الضمانات" },
  { field: "market.payment_reality", why: "واقع الدفع بيحدد إيه اللي ينفع تطلبه من العميل", label: "واقع الدفع" },
  { field: "market.logistics_reality", why: "واقع الشحن بيحدد وعد التوصيل اللي تكتبه", label: "واقع الشحن" },
  { field: "audience.persona", why: "من غير البيرسونا الرسالة بتتكلم مع حد مش موجود", label: "البيرسونا" },
  // التلاتة دول مش من الـ١٤ اللي اتعتمدوا، بس المراحل بتقراهم من الكود: `messaging.banned_words` قاعدة
  // على كل مرحلة (`execute.ts`)، و`messaging.voice_guardrails` بوابة `agent_24`، و`audience.language`
  // بتحدد لغة النص. السؤال عنهم أثناء التشغيل معناه إن المستخدم بدأ واستنى وبعدين اتقاله «ناقص».
  { field: "messaging.banned_words", why: "الكلمات الممنوعة قاعدة بتمشي على كل مرحلة، ومن غيرها مفيش بوابة تمنع", label: "الكلمات الممنوعة" },
  { field: "messaging.voice_guardrails", why: "قواعد الصوت لازم تكون قابلة للتنفيذ، مش وصف", label: "قواعد الصوت" },
  { field: "audience.language", why: "لغة الجمهور بتحدد لغة كل نص بيطلع", label: "لغة الجمهور" },
] as const;

/**
 * كل حقل أي مرحلة من العشرين بتقراه من البراند برين قبل ما تبدأ.
 *
 * البوابة القديمة كانت بتسأل أثناء التشغيل: مرحلة تقول «ناقص»، فالرن يقف، والمستخدم كان بدأ واستنى.
 * دلوقتي الباب بيسأل قبل أول نداء — لا حقل يتطلب في النص.
 */
export function fieldsEveryStageNeeds(): ReadonlyArray<{ field: string; label: string; why: string }> {
  return REQUIRED_FIELDS;
}

export const REQUIRED_FIELD_COUNT = REQUIRED_FIELDS.length;
