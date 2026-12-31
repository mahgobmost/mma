export type FieldType = "text" | "longtext" | "list";
export type FieldDef = {
  key: string;
  label: string;
  type: FieldType;
  question: string;
  columns?: { key: string; label: string }[];
  /**
   * True for a field that can only be answered by real campaign results: what won, what lost,
   * what a past campaign spent. Nobody can fill it on day one, so it is counted apart from the
   * fields a person can fill now — otherwise the meter shows a gap no one can close and an empty
   * field looks like laziness instead of missing evidence.
   */
  waitsForCampaign?: boolean;
};
export type SectionDef = { key: string; label: string; fields: FieldDef[] };

export const BRAND_BRAIN_SECTIONS: SectionDef[] = [
  { key: "company", label: "الشركة", fields: [
    { key: "brand_name", label: "اسم البراند", type: "text", question: "إيه الاسم التجاري اللي بيظهر للعميل؟" },
    { key: "legal_name", label: "الاسم القانوني", type: "text", question: "الاسم القانوني المسجل إيه؟" },
    { key: "country", label: "البلد", type: "text", question: "الشركة مسجلة في أي بلد؟" },
    { key: "category", label: "المجال", type: "text", question: "المجال/الفئة اللي بتشتغل فيها إيه؟" },
    { key: "website", label: "الموقع", type: "text", question: "إيه رابط الموقع الرسمي؟" },
    { key: "social", label: "السوشيال", type: "longtext", question: "إيه حسابات السوشيال الرسمية؟" },
    { key: "business_model", label: "نموذج العمل", type: "longtext", question: "بتبيع إزاي: COD، اشتراك، جملة؟" },
    { key: "market_type", label: "نوع السوق", type: "text", question: "B2C ولا B2B ولا الاتنين؟" },
    { key: "business_goals", label: "أهداف البزنس", type: "longtext", question: "إيه أهداف البزنس بالأرقام للسنة الجاية؟" } ] },
  { key: "products", label: "كتالوج المنتجات", fields: [
    { key: "products", label: "المنتجات", type: "list", question: "إيه المنتجات وأسعارها وتكاليفها؟", columns: [
      { key: "name", label: "الاسم" }, { key: "category", label: "الفئة" }, { key: "sku", label: "SKU" },
      { key: "price", label: "السعر" }, { key: "cost", label: "التكلفة" }, { key: "shipping", label: "الشحن" },
      { key: "return_cost", label: "تكلفة المرتجع" }, { key: "benefits", label: "الفوائد" },
      { key: "features", label: "الخصائص" }, { key: "claims", label: "الادعاءات" }, { key: "constraints", label: "قيود" } ] } ] },
  { key: "audience", label: "الجمهور", fields: [
    { key: "persona", label: "البيرسونا", type: "longtext", question: "مين العميل الأساسي بسلوكه ومعتقده؟" },
    { key: "segments", label: "الشرائح", type: "longtext", question: "إيه الشرائح الأساسية والثانوية؟" },
    { key: "jtbd", label: "المهام (JTBD)", type: "longtext", question: "العميل بيحاول ينجز إيه فعليًا؟" },
    { key: "awareness", label: "مستوى الوعي", type: "text", question: "الجمهور واعي بإيه: المشكلة، الحل، المنتج؟" },
    { key: "sophistication", label: "مستوى تشبع السوق", type: "text", question: "السوق شاف عروض زي دي قبل كده؟" },
    { key: "pains", label: "نقاط الألم (مرتبة)", type: "longtext", question: "أكبر ٥ آلام مرتبة بالدليل؟" },
    { key: "desires", label: "الرغبات", type: "longtext", question: "إيه الحصيلة اللي بيتمناها؟" },
    { key: "objections", label: "الاعتراضات (مرتبة)", type: "longtext", question: "إيه الاعتراضات مرتبة بأهميتها؟" },
    { key: "triggers", label: "محفزات الشراء", type: "longtext", question: "إيه اللي بيخليه يشتري دلوقتي؟" },
    { key: "language", label: "لغة الجمهور", type: "longtext", question: "إيه الكلمات اللي بيستخدمها فعليًا (بمصدر)؟" },
    { key: "vocabulary", label: "المفردات", type: "longtext", question: "إيه المفردات المتكررة في كلامه (بمصدر)؟" },
    { key: "emotional_drivers", label: "دوافع عاطفية", type: "longtext", question: "إيه الدافع العاطفي وراء الشراء؟" },
    { key: "functional_drivers", label: "دوافع وظيفية", type: "longtext", question: "إيه الدافع الوظيفي؟" },
    { key: "trust_signals", label: "إشارات الثقة", type: "longtext", question: "إيه اللي بيبني ثقته؟" } ] },
  { key: "market", label: "السوق", fields: [
    { key: "trends", label: "الترند", type: "longtext", question: "إيه الترندات الموثقة في السوق؟" },
    { key: "seasonality", label: "الموسمية", type: "longtext", question: "إيه مواسم الطلب؟" },
    { key: "demand", label: "الطلب", type: "longtext", question: "إيه حجم الطلب ومصدره؟" },
    { key: "search_intent", label: "سيرش إنتنت", type: "longtext", question: "الناس بتدور على إيه؟" },
    { key: "opportunities", label: "فرص", type: "longtext", question: "إيه الفرص المتاحة؟" },
    { key: "threats", label: "تهديدات", type: "longtext", question: "إيه التهديدات؟" },
    { key: "payment_reality", label: "واقع الدفع", type: "text", question: "الدفع عند الاستلام ولا كارت؟ إيه النسب؟" },
    { key: "logistics_reality", label: "واقع الشحن", type: "text", question: "الشحن بيتم إزاي وبتكلفة كام ومدة كام؟" } ] },
  { key: "competitors", label: "المنافسون", fields: [
    { key: "competitors", label: "المنافسون", type: "list", question: "مين المنافسين وأسعارهم ورسائلهم؟ حطي لينك صفحة كل منافس — اللينك بيتقرا تلقائيًا، والبحث عنهم خطوة متصفح مش تلقائي.", columns: [
      { key: "name", label: "الاسم" }, { key: "url", label: "الرابط" }, { key: "offer", label: "العرض" },
      { key: "prices", label: "الأسعار" }, { key: "messaging", label: "الرسائل" }, { key: "positioning", label: "التموضع" },
      { key: "creative_style", label: "ستايل الكريتيف" }, { key: "strengths", label: "نقاط القوة" },
      { key: "weaknesses", label: "نقاط الضعف" }, { key: "sources", label: "المصادر" } ] } ] },
  { key: "strategy", label: "استراتيجية البراند", fields: [
    { key: "mission", label: "الرسالة", type: "longtext", question: "رسالة البراند في سطر؟" },
    { key: "vision", label: "الرؤية", type: "longtext", question: "الرؤية؟" },
    { key: "values", label: "القيم", type: "longtext", question: "إيه القيم اللي بتوجّه القرارات؟" },
    { key: "positioning", label: "التموضع", type: "longtext", question: "إيه التموضع المعتمد؟" },
    { key: "brand_promise", label: "وعد البراند", type: "text", question: "الوعد اللي بتقدر تنفذه دايمًا؟" },
    { key: "unique_mechanism", label: "الآلية الفريدة", type: "text", question: "إيه الآلية اللي بتخليك مختلف؟" },
    { key: "personality", label: "شخصية البراند", type: "text", question: "شخصية البراند في ٣ صفات؟" },
    { key: "archetype", label: "الأركيتايب", type: "text", question: "الأركيتايب؟" } ] },
  { key: "messaging", label: "الرسائل", fields: [
    { key: "core_message", label: "الرسالة الأساسية", type: "text", question: "الرسالة الأساسية؟" },
    { key: "supporting_messages", label: "الرسائل المساندة", type: "longtext", question: "الرسائل المساندة؟" },
    { key: "value_proposition", label: "القيمة المقترحة", type: "longtext", question: "القيمة المقترحة؟" },
    { key: "elevator_pitch", label: "الإليفيتور بيتش", type: "longtext", question: "الإليفيتور بيتش؟" },
    { key: "tone", label: "نبرة الصوت", type: "text", question: "النبرة إيه؟" },
    { key: "vocabulary", label: "المفردات المسموحة", type: "longtext", question: "إيه المفردات المسموحة؟" },
    { key: "banned_words", label: "الكلمات الممنوعة", type: "longtext", question: "إيه الكلمات الممنوعة؟ (بتتحقق آليًا)" },
    { key: "tagline", label: "الشعار", type: "text", question: "إيه الشعار اللي بيقعد في دماغ العميل؟ (٨ كلمات أو أقل)" },
    { key: "cta_library", label: "مكتبة النداءات (CTA)", type: "list", question: "إيه النداءات الجاهزة لكل قناة وكل مرحلة وعي؟", columns: [
      { key: "text", label: "نص النداء" }, { key: "channel", label: "القناة" },
      { key: "awareness", label: "مرحلة الوعي" }, { key: "when", label: "امتى تستخدمه" } ] },
    { key: "faq", label: "الأسئلة الشائعة (رسائل)", type: "list", question: "إيه الأسئلة اللي بتتكرر من الجمهور بكلامه هو؟", columns: [
      { key: "question", label: "السؤال" }, { key: "answer", label: "الرد" },
      { key: "objection", label: "الاعتراض اللي بيغطيه" } ] } ] },
  { key: "offers", label: "مكتبة العروض", fields: [
    { key: "offers", label: "العروض", type: "longtext", question: "إيه العروض الحالية؟" },
    { key: "bundles", label: "الباكدجات", type: "longtext", question: "إيه الباكدجات؟" },
    { key: "guarantees", label: "الضمانات", type: "longtext", question: "إيه الضمان؟" },
    { key: "bonuses", label: "البونصات", type: "longtext", question: "إيه البونصات؟" },
    { key: "pricing_rules", label: "قواعد التسعير", type: "longtext", question: "إيه قواعد التسعير؟" },
    { key: "discount_rules", label: "قواعد الخصم", type: "longtext", question: "إيه قواعد الخصم؟" } ] },
  { key: "creative", label: "مكتبة الكريتيف", fields: [
    { key: "winning_hooks", waitsForCampaign: true, label: "هوكات كاسبة", type: "longtext", question: "إيه الهوكات اللي اشتغلت (بالدليل)؟" },
    { key: "winning_angles", waitsForCampaign: true, label: "انجلز كاسبة", type: "longtext", question: "إيه الانجلز اللي اشتغلت؟" },
    { key: "winning_ctas", waitsForCampaign: true, label: "CTA كاسب", type: "longtext", question: "إيه الـCTA اللي اشتغل؟" },
    { key: "winning_concepts", waitsForCampaign: true, label: "كونسبتس كاسبة", type: "longtext", question: "إيه الكونسبتس اللي اشتغلت؟" },
    { key: "formats", waitsForCampaign: true, label: "الفورماتس", type: "longtext", question: "إيه الفورماتس المتاحة؟" },
    { key: "visual_styles", waitsForCampaign: true, label: "ستايلات بصرية", type: "longtext", question: "إيه الستايل البصري؟" },
    { key: "losing_hooks", waitsForCampaign: true, label: "هوكات فاشلة", type: "longtext", question: "إيه الهوكات اللي فشلت؟" },
    { key: "losing_creatives", waitsForCampaign: true, label: "كريتيفات فاشلة", type: "longtext", question: "إيه الكريتيفات اللي فشلت؟" },
    { key: "losing_angles", waitsForCampaign: true, label: "انجلز فاشلة", type: "longtext", question: "إيه الانجلز اللي فشلت؟" } ] },
  { key: "campaigns", label: "ذاكرة الحملات", fields: [
    { key: "campaigns", waitsForCampaign: true, label: "الحملات", type: "list", question: "إيه الحملات السابقة بأرقامها؟", columns: [
      { key: "name", label: "الحملة" }, { key: "objective", label: "الهدف" }, { key: "audience", label: "الجمهور" },
      { key: "spend", label: "الصرف" }, { key: "ctr", label: "CTR" }, { key: "cpm", label: "CPM" },
      { key: "cpa", label: "CPA" }, { key: "cvr", label: "CVR" }, { key: "roas", label: "ROAS" },
      { key: "results", label: "النتائج" }, { key: "lessons", label: "الدروس" } ] } ] },
  { key: "learning", label: "ذاكرة التعلّم", fields: [
    { key: "what_worked", waitsForCampaign: true, label: "اللي اشتغل", type: "longtext", question: "إيه اللي اشتغل فعلًا؟" },
    { key: "why", waitsForCampaign: true, label: "ليه", type: "longtext", question: "ليه اشتغل؟" },
    { key: "evidence", waitsForCampaign: true, label: "الدليل", type: "longtext", question: "إيه الدليل؟" },
    { key: "recommendation", waitsForCampaign: true, label: "التوصية", type: "longtext", question: "إيه التوصية الجاية؟" } ] },
];

export const ALL_FIELDS = BRAND_BRAIN_SECTIONS.flatMap((s) => s.fields.map((f) => ({ ...f, section: s.key })));
