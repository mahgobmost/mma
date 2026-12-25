// The metrics catalogue: what each number means, how it is computed, and what to do about it.
//
// The owner's rule is that analysis is on his numbers, never on generalities, and that a benchmark
// without a source is invented. So every entry carries its formula, the direction that is good, how
// to read it when it moves either way, the two causes that explain most of the movement, the check
// that tells them apart, and the decision. No benchmark number is stored here: the field says
// "unavailable" until a sourced reference exists.

export type Metric = {
  key: string;
  title: string;
  /** Where the number comes from: the dashboard, the platform, or arithmetic on other metrics. */
  source: "meta" | "google" | "tiktok" | "shopify" | "derived";
  formula: string;
  unit: "currency" | "count" | "percent" | "ratio";
  /** Which direction is good: up, down, or it depends on the stage. */
  good: "up" | "down" | "context";
  highReads: string;
  lowReads: string;
  commonCauses: [string, string];
  check: string;
  decision: string;
};

export const METRICS: Metric[] = [
  { key: "spend", title: "الإنفاق", source: "meta", formula: "مجموع الإنفاق على الكامبين في الفترة", unit: "currency", good: "context",
    highReads: "بتشتري حجم أكبر — يستاهل بس لو التكلفة لكل طلب ثابتة", lowReads: "بتشتري أقل — ممكن تكون مقيّد بالميزانية أو التوزيع",
    commonCauses: ["ميزانية الكامبين اليومية", "إيقاف/تعديل الإعلانات في نص الفترة"], check: "قارن الإنفاق اليومي بخط الأساس قبل التعديل", decision: "زوّد بس لو تكلفة الطلب تحت السقف" },
  { key: "impressions", title: "الظهور", source: "meta", formula: "عدد مرات ظهور الإعلان", unit: "count", good: "context",
    highReads: "وصول واسع — بس راجع التكرار لو زاد", lowReads: "الوصول محدود — الجمهور أو الميزانية أو الرفض",
    commonCauses: ["حجم الجمهور المستهدف", "ميزانية أو مزايدة منخفضة"], check: "اقرأ Frequency مع Reach قبل أي قرار", decision: "وسّع الجمهور أو الميزانية لو التكرار لسه منخفض" },
  { key: "ctr", title: "نسبة النقر", source: "meta", formula: "النقرات ÷ الظهور × ١٠٠", unit: "percent", good: "up",
    highReads: "الرسالة والهوك بيشتغلوا", lowReads: "الهوك أو الصورة أو الجمهور مش متوافق",
    commonCauses: ["هوك ضعيف في أول ثانيتين", "جمهور مش مناسب للعرض"], check: "اختبر نفس الإعلان على جمهور تاني، ونفس الجمهور بإعلان تاني", decision: "غيّر الهوك قبل ما تلمس الميزانية" },
  { key: "cpc", title: "تكلفة النقرة", source: "meta", formula: "الإنفاق ÷ النقرات", unit: "currency", good: "down",
    highReads: "المزايدة غالية أو الـCTR واطي", lowReads: "رخيص — بس راجع جودة النقرة",
    commonCauses: ["منافسة على نفس الجمهور", "CTR واطي بيرفع التكلفة"], check: "حلّل CTR قبل الحكم على التكلفة", decision: "حسّن الكريتيف قبل زيادة الميزانية" },
  { key: "cpm", title: "تكلفة الألف ظهور", source: "meta", formula: "الإنفاق ÷ الظهور × ١٠٠٠", unit: "currency", good: "down",
    highReads: "المنافسة أو الجمهور الضيق أو جودة الإعلان", lowReads: "توزيع رخيص — ممكن يبقى جمهور واسع أقل صلة",
    commonCauses: ["ضيق الجمهور", "موسم منافسة عالي"], check: "قارن CPM عبر الأيام لنفس الجمهور", decision: "لو CPM زاد والـCTR ثابت، وسّع الجمهور" },
  { key: "frequency", title: "التكرار", source: "meta", formula: "الظهور ÷ الوصول", unit: "ratio", good: "down",
    highReads: "نفس الناس شايفين الإعلان كتير — إحراق بيبدأ", lowReads: "وصول جديد لسه بيحصل",
    commonCauses: ["جمهور صغير", "ميزانية مركّزة على جمهور ضيق"], check: "قارن CTR قبل وبعد ارتفاع التكرار", decision: "بدّل الكريتيف أو وسّع الجمهور" },
  { key: "reach", title: "الوصول", source: "meta", formula: "عدد الأشخاص المختلفين اللي شافوا الإعلان", unit: "count", good: "up",
    highReads: "قاعدتك بتكبر", lowReads: "محتاج توسيع",
    commonCauses: ["استهداف ضيق", "ميزانية محدودة"], check: "اقرأه مع التكرار", decision: "وسّع لو التكرار فوق ٣ والوصول ثابت" },
  { key: "clicks", title: "النقرات", source: "meta", formula: "عدد النقرات على الإعلان", unit: "count", good: "up",
    highReads: "فيه اهتمام", lowReads: "مفيش اهتمام كفاية",
    commonCauses: ["هوك/كريتيف", "جمهور"], check: "راجع CTR قبل الكلام عن الحجم", decision: "حسّن الكريتيف مش الميزانية" },
  { key: "lp_views", title: "مشاهدات صفحة الهبوط", source: "derived", formula: "من تقرير الجلسات أو البكسل", unit: "count", good: "up",
    highReads: "النقرة وصلت فعلًا", lowReads: "فيه نقرة ضايعة قبل الصفحة",
    commonCauses: ["بطء تحميل الصفحة", "رابط غلط أو تحويل زائد"], check: "قارن النقرات بمشاهدات الصفحة لنفس الفترة", decision: "لو الفرق كبير، صلّح السرعة أو الرابط" },
  { key: "atc", title: "إضافة للسلة", source: "shopify", formula: "عدد مرات الإضافة للسلة", unit: "count", good: "up",
    highReads: "المنتج والعرض مقنعين", lowReads: "الصفحة أو السعر بيوقفوا",
    commonCauses: ["صفحة المنتج ضعيفة", "سعر أو شحن مفاجئ"], check: "اقرأ الصفحة كأنك عميل وسجّل أول اعتراض", decision: "اختبر بلوك عرض أو ضمان" },
  { key: "checkout", title: "بدء الدفع", source: "shopify", formula: "عدد مرات بدء الدفع", unit: "count", good: "up",
    highReads: "نية شراء حقيقية", lowReads: "فيه فجوة بين السلة والدفع",
    commonCauses: ["مصاريف ظهرت متأخر", "خطوات دفع كتير"], check: "اختبر رحلة الدفع بنفسك على الموبايل", decision: "قلّل الخطوات وأظهر الشحن بدري" },
  { key: "orders", title: "الطلبات", source: "shopify", formula: "عدد الطلبات المؤكدة", unit: "count", good: "up",
    highReads: "الحلقة بتقفل", lowReads: "فيه عطل في أي مرحلة",
    commonCauses: ["تكلفة/عرض", "مشكلة في الدفع أو التوصيل"], check: "تتبّع من النقرة للطلب على نفس اليوم", decision: "صلّح أضعف مرحلة قبل زيادة الإنفاق" },
  { key: "cpa", title: "تكلفة الطلب", source: "derived", formula: "الإنفاق ÷ الطلبات", unit: "currency", good: "down",
    highReads: "الطلب بيغلى — راجع أي مرحلة اتدهورت", lowReads: "كفاءة عالية — قابل للتوسيع",
    commonCauses: ["CTR واطي", "تحويل صفحة ضعيف"], check: "فكّك CPA لـCPC × معدل التحويل", decision: "وسّع بس لو CPA تحت سقف الهامش" },
  { key: "cvr", title: "معدل التحويل", source: "derived", formula: "الطلبات ÷ مشاهدات الصفحة × ١٠٠", unit: "percent", good: "up",
    highReads: "الصفحة مقنعة", lowReads: "الصفحة أو السعر أو الثقة",
    commonCauses: ["صفحة هبوط ضعيفة", "شحن/دفع مش واضح"], check: "قارن CVR بين صفحتين أو عرضين", decision: "اختبر عرض أو ضمان قبل تغيير الجمهور" },
  { key: "aov", title: "متوسط قيمة الطلب", source: "shopify", formula: "الإيراد ÷ عدد الطلبات", unit: "currency", good: "up",
    highReads: "الباندل بيشتغل", lowReads: "العميل بياخد قطعة واحدة",
    commonCauses: ["مفيش عرض باندل واضح", "المنتجات التانية مش معروضة"], check: "قارن AOV مع وبدون باندل", decision: "اعرض باندل في صفحة المنتج والسلة" },
  { key: "roas", title: "العائد على الإنفاق", source: "derived", formula: "الإيراد ÷ الإنفاق", unit: "ratio", good: "up",
    highReads: "الإنفاق بيرجع بربح", lowReads: "بتصرف أكتر من اللي بيرجع",
    commonCauses: ["CPA عالي", "AOV واطي"], check: "احسب التعادل من الهامش الحقيقي مش من الإيراد", decision: "قلّل الإنفاق على الكامبين اللي تحت التعادل" },
  { key: "cancellations", title: "نسبة الإلغاء", source: "shopify", formula: "الطلبات الملغية ÷ الطلبات × ١٠٠", unit: "percent", good: "down",
    highReads: "فيه مشكلة في التوصيل أو الوعد", lowReads: "الوعود واقعية",
    commonCauses: ["مدة توصيل أطول من الموعود", "سعر ظهر متأخر"], check: "اسأل ٥ عملاء ألغوا السبب بالحرف", decision: "صلّح الوعد قبل زيادة الطلبات" },
  { key: "returns", title: "نسبة المرتجع", source: "shopify", formula: "المرتجعات ÷ الطلبات المسلّمة × ١٠٠", unit: "percent", good: "down",
    highReads: "التوقعات مش متطابقة مع المنتج", lowReads: "الوصف دقيق",
    commonCauses: ["صور/وصف مبالغ", "مقاس أو خامة مختلفة عن المتوقع"], check: "قارن سبب الإرجاع بأول ٣ أسباب مسجلة", decision: "عدّل الصور والوصف مش العرض" },
  { key: "delivery_days", title: "مدة التوصيل", source: "shopify", formula: "متوسط (تاريخ التسليم − تاريخ الطلب)", unit: "count", good: "down",
    highReads: "الوعد بيتأخر — الإلغاء هيزيد", lowReads: "التجربة سريعة",
    commonCauses: ["ضغط على شركة الشحن", "مخزون مش متاح"], check: "قارن المدة الموعودة بالمدة الفعلية أسبوع بأسبوع", decision: "عدّل الوعد المعلن للمدة الحقيقية" },
  { key: "hook_rate", title: "ثبات الهوك (٣ ثواني)", source: "tiktok", formula: "مشاهدات ٣ ثواني ÷ مرات الظهور × ١٠٠", unit: "percent", good: "up",
    highReads: "الهوك بيمسك", lowReads: "الهوك بيضيع في أول ثانية",
    commonCauses: ["أول مشهد ممل", "نص على الشاشة مش واضح"], check: "اختبر ٣ هوكات على نفس الفيديو", decision: "غيّر أول ثانيتين وحدها" },
  { key: "hold_rate", title: "الإكمال", source: "tiktok", formula: "مشاهدات كاملة ÷ مشاهدات × ١٠٠", unit: "percent", good: "up",
    highReads: "المحتوى بيشد للنهاية", lowReads: "فيه جزء بيخلي الناس تمشي",
    commonCauses: ["طول زيادة", "إيقاع بطيء في النص"], check: "شوف لحظة السقوط في التحليلات", decision: "قصّر الفيديو أو حرّك الإيقاع" },
];

export function metricByKey(key: string): Metric | undefined {
  return METRICS.find((m) => m.key === key);
}

/**
 * The reading of one metric against the stage it belongs to. The catalogue never invents a target:
 * a number is compared with the account's own baseline, and a benchmark without a source is not
 * offered at all.
 */
export function readMetric(key: string, value: number, baseline: number | null): { metric: Metric; reading: string; needsBaseline: boolean } | null {
  const metric = metricByKey(key);
  if (!metric) return null;
  if (baseline === null || !Number.isFinite(baseline)) {
    return { metric, reading: "مفيش خط أساس مسجل — أول قراءة تتسجل كخط أساس، ومفيش حكم قبلها.", needsBaseline: true };
  }
  const delta = baseline === 0 ? null : ((value - baseline) / baseline) * 100;
  if (delta === null) return { metric, reading: "خط الأساس صفر — النسبة مش معرّفة.", needsBaseline: true };
  const moved = delta >= 0 ? metric.good === "up" ? "أحسن" : metric.good === "down" ? "أسوأ" : "اتحرك لفوق" : metric.good === "up" ? "أسوأ" : metric.good === "down" ? "أحسن" : "اتحرك لتحت";
  return { metric, reading: `${moved} بنسبة ${Math.abs(Math.round(delta))}٪ عن خط الأساس`, needsBaseline: false };
}
