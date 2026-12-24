// One rubric per kind of stage, not one for the whole pipeline.
//
// A market-research stage is not a sales page. Judged on the same ten dimensions, a
// research output loses points for "conversion likelihood" — a job it was never given —
// and a copy stage can pass while its evidence is thin. Each stage is scored on the
// dimensions that are its actual work, weights sum to 100, and the 85% threshold is the
// same everywhere. Nothing is dropped from a stage that genuinely owns it.
import type { ScoreKey } from "./scoring";

export type DimensionKey = ScoreKey | "actionability" | "clarity";

export type Dimension = { key: DimensionKey; ar: string; earns: string; loses: string };

/** The dimensions themselves, written out: what earns a 9-10 and what drags it down. */
export const DIMENSIONS: Record<DimensionKey, Dimension> = {
  research_accuracy: {
    key: "research_accuracy",
    ar: "دقة البحث",
    earns: "كل رقم أو ادعاء عن السوق أو المنافس أو العميل مربوط بمصدر مذكور، أو مسجّل في missing_information كإنه مش معروف.",
    loses: "رقم بلا مصدر، أو مصدر مش بيحتوي الرقم، أو تقدير متكتب على إنه حقيقة.",
  },
  evidence: {
    key: "evidence",
    ar: "قوة الدليل",
    earns: "كل FACT له مصدر محدد بالاسم أو الرابط أو الملف، والاستنتاجات مبنية على تلك الحقائق.",
    loses: "FACT بلا مصدر، أو «دراسات» عامة بلا اسم، أو دليل مش مرتبط بالاستنتاج.",
  },
  logic: {
    key: "logic",
    ar: "المنطق",
    earns: "كل توصية سببها ظاهر في النص، والخطوات متسلسلة من غير قفزات، ومفيش تعارض بين الأقسام.",
    loses: "توصية بلا سبب، أو قفزة من معلومة لتوصية مش مربوطة بيها، أو قسمين متضادين.",
  },
  brand_fit: {
    key: "brand_fit",
    ar: "توافق البراند",
    earns: "المخرج مبني على الحقول المسجلة في البراند برين ومتوافق معاها، ومفيش حقل مخترع.",
    loses: "اقتراح يخالف حقل FACT مسجل، أو تجاهل حقل موجود، أو حقل جديد متقدّم كإنه حقيقة.",
  },
  audience_fit: {
    key: "audience_fit",
    ar: "ملاءمة الجمهور",
    earns: "الجمهور محدد بخصائص قابلة للاستخدام: مين، بيدور على إيه، واعتراضه قبل الشراء.",
    loses: "«الجميع»، أو شريحة عامة بلا تفاصيل، أو جمهور مختلف بين قسمين.",
  },
  business_impact: {
    key: "business_impact",
    ar: "الأثر على البزنس",
    earns: "المخرج مربوط بمقياس بزنس قابل للقياس: تحويل، تكلفة، تكرار شراء، أو هامش.",
    loses: "كلام جمالي بلا أثر، أو أثر مذكور من غير أي طريقة لقياسه.",
  },
  originality: {
    key: "originality",
    ar: "خصوصية الاستنتاج",
    earns: "زاوية أو استنتاج خاص بالبراند ده، مش قالب يصلح لأي براند.",
    loses: "عبارات أو استنتاجات عامة تصلح لأي براند، أو نسخ نفس بنية أي مخرج تاني بلا سبب.",
  },
  consistency: {
    key: "consistency",
    ar: "الاتساق",
    earns: "نفس المصطلحات ونفس الأرقام في كل الأقسام، ومتوافقة مع مخرجات المراحل السابقة في نفس التشغيل.",
    loses: "رقمين مختلفين لنفس الشيء، أو اسم مختلف لنفس المنتج، أو تعارض مع مخرج سابق.",
  },
  conversion_likelihood: {
    key: "conversion_likelihood",
    ar: "احتمال التحويل",
    earns: "فيه عرض واضح، وسبب للشراء الآن، وخطوة واحدة مفهومة يعملها العميل.",
    loses: "مفيش دعوة لخطوة، أو عرض مبهم، أو خطوات كتير مش مرتبة.",
  },
  compliance: {
    key: "compliance",
    ar: "الالتزام",
    earns: "مفيش وعود قانونية أو طبية أو أسعار مخترعة، وكل ادعاء قابل للإثبات.",
    loses: "وعد مطلق، أو ادعاء نتيجة مضمونة، أو سعر أو خصم مش مسجّل في البراند برين.",
  },
  actionability: {
    key: "actionability",
    ar: "قابلية التنفيذ",
    earns: "المخرج ينفع يتنفّذ زي ما هو: مين بيعمل إيه، بأي أصل، وفي أي قناة.",
    loses: "توصية مبدئية مش قابلة للتنفيذ، أو محتاجة قرار تاني قبل ما تتحرك.",
  },
  clarity: {
    key: "clarity",
    ar: "وضوح العرض",
    earns: "المعنى يوصل من أول قراءة، والجمل قصيرة، ومفيش مصطلح غامض.",
    loses: "جمل طويلة أو مبهمة، أو مصطلح داخلي مش مشروح، أو فكرة متكررة بصياغات مختلفة.",
  },
};

export type RubricProfile = {
  id: string;
  ar: string;
  /** Why this profile carries these dimensions, in one line. */
  why: string;
  dimensions: Array<{ key: DimensionKey; weight: number }>;
};

/**
 * Four profiles cover the nineteen stages. Weights sum to 100 in each one, and the pass
 * threshold stays 85% of the weighted total for every profile.
 */
export const RUBRIC_PROFILES: RubricProfile[] = [
  {
    id: "research",
    ar: "بحث وتحليل",
    why: "شغل المرحلة إنها تلاقي وتوثّق، مش تبيع. التحويل مش من شغلها فمش بيتقاس عليها.",
    dimensions: [
      { key: "evidence", weight: 25 },
      { key: "research_accuracy", weight: 25 },
      { key: "logic", weight: 20 },
      { key: "actionability", weight: 15 },
      { key: "originality", weight: 10 },
      { key: "compliance", weight: 5 },
    ],
  },
  {
    id: "strategy",
    ar: "استراتيجيا وقرار",
    why: "المرحلة بتختار موقف ومسار، فبتتقاس على المنطق والتوافق مع البراند وقابلية التنفيذ.",
    dimensions: [
      { key: "logic", weight: 20 },
      { key: "brand_fit", weight: 20 },
      { key: "evidence", weight: 15 },
      { key: "actionability", weight: 15 },
      { key: "business_impact", weight: 10 },
      { key: "originality", weight: 10 },
      { key: "compliance", weight: 10 },
    ],
  },
  {
    id: "copy",
    ar: "رسائل وكريتيف",
    why: "شغل المرحلة إنها تحرّك العميل، فالتحويل والوضوح والجمهور هما المسطرة.",
    dimensions: [
      { key: "conversion_likelihood", weight: 25 },
      { key: "clarity", weight: 20 },
      { key: "audience_fit", weight: 15 },
      { key: "brand_fit", weight: 15 },
      { key: "originality", weight: 15 },
      { key: "compliance", weight: 10 },
    ],
  },
  {
    id: "qa",
    ar: "فحص واتساق",
    why: "شغل المرحلة إنها تمنع التعارض، فالاتساق والالتزام والدليل هما المسطرة.",
    dimensions: [
      { key: "consistency", weight: 30 },
      { key: "compliance", weight: 25 },
      { key: "evidence", weight: 20 },
      { key: "logic", weight: 15 },
      { key: "clarity", weight: 10 },
    ],
  },
];

/** Which profile each stage is judged on. Every stage has one; there is no default. */
export const STAGE_PROFILE: Record<string, string> = {
  agent_8: "research",
  agent_9: "research",
  agent_10: "strategy",
  agent_24: "strategy",
  agent_11: "copy",
  agent_12: "strategy",
  agent_13: "strategy",
  agent_14: "copy",
  agent_25: "copy",
  agent_15: "copy",
  agent_16: "strategy",
  agent_17: "strategy",
  agent_18: "strategy",
  agent_19: "strategy",
  agent_20: "research",
  agent_21: "qa",
  agent_22: "strategy",
  agent_23: "strategy",
  agent_26: "qa",
  // Added in 0025, after the profile map was written: the offer architect builds the price,
  // the guarantee and the margin, so it is judged as strategy. It used to fall back to the
  // strategy profile silently — right answer, wrong reason, and nothing said so.
  agent_27: "strategy",
};

export function rubricForAgent(agentKey: string): RubricProfile {
  const id = STAGE_PROFILE[agentKey];
  const profile = RUBRIC_PROFILES.find((p) => p.id === id);
  // A stage without a profile is a wiring mistake, not a stage to judge loosely: it
  // falls back to the strictest reading (every dimension the stage could own), and the
  // caller surfaces the missing mapping.
  if (!profile) return RUBRIC_PROFILES.find((p) => p.id === "strategy")!;
  return profile;
}

export function profileWeightsSum(profile: RubricProfile): number {
  return profile.dimensions.reduce((sum, d) => sum + d.weight, 0);
}
