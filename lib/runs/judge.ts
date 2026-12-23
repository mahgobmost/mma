// The judge: a second model call that scores an output against the written rubric.
//
// The model that wrote an output never grades it. A self score moves with prompt
// wording, not with output quality; a separate judge reads the same rubric every time
// and scores what is on the page. The gate reads the judge's average, and the writer's
// own `quality_score` is stored next to it so the two can be compared later.
import type { ModelProvider } from "../ai/provider";
import { extractJson } from "./json";
import { SCORE_DIMENSIONS, type ScoreKey } from "./scoring";

/**
 * The rubric, written out: every dimension says what earns a 9-10, and what drags it
 * down. A bare "score out of 10" is a random number; these rules are what makes two
 * runs comparable.
 */
export const RUBRIC: Array<{ key: ScoreKey; ar: string; earns: string; loses: string }> = [
  {
    key: "research_accuracy",
    ar: "دقة البحث",
    earns: "كل رقم أو ادعاء عن السوق أو المنافس أو العميل إما مربوط بمصدر مذكور في المخرج، أو مسجّل في missing_information كإنه مش معروف.",
    loses: "رقم بلا مصدر، أو مصدر مذكور مش بيحتوي الرقم، أو تقدير متكتب على إنه حقيقة.",
  },
  {
    key: "evidence",
    ar: "الدليل",
    earns: "كل FACT له مصدر محدد بالاسم أو الرابط أو الملف، والتوصيات مبنية على تلك الحقائق.",
    loses: "FACT بلا مصدر، أو «دراسات» و«إحصاءات» عامة بلا اسم، أو دليل مش مرتبط بالتوصية.",
  },
  {
    key: "logic",
    ar: "المنطق",
    earns: "كل توصية سببها ظاهر في النص، والخطوات متسلسلة من غير قفزات، ومفيش تعارض بين الأقسام.",
    loses: "توصية بلا سبب، أو قفزة من معلومة لتوصية مش مربوطة بيها، أو قسمين بيقولوا حاجتين متضادتين.",
  },
  {
    key: "brand_fit",
    ar: "توافق البراند",
    earns: "المخرج مبني على الحقول المسجلة في البراند برين، ومتوافق معاها، ومفيش حقل مخترع.",
    loses: "اقتراح يخالف حقل FACT مسجل، أو تجاهل حقل موجود، أو حقل جديد متقدّم كإنه حقيقة.",
  },
  {
    key: "audience_fit",
    ar: "ملاءمة الجمهور",
    earns: "الجمهور محدد بخصائص قابلة للاستخدام: مين، بيدور على إيه، واعتراضه قبل الشراء.",
    loses: "«الجميع»، أو شريحة عامة بلا تفاصيل، أو جمهور مختلف بين قسمين.",
  },
  {
    key: "business_impact",
    ar: "الأثر على البزنس",
    earns: "المخرج مربوط بمقياس بزنس قابل للقياس: تحويل، تكلفة، تكرار شراء، أو هامش.",
    loses: "كلام جمالي بلا أثر، أو أثر مذكور من غير أي طريقة لقياسه.",
  },
  {
    key: "originality",
    ar: "الأصالة",
    earns: "زاوية أو صياغة خاصة بالبراند ده، مش قالب يصلح لأي براند.",
    loses: "عبارات تسويقية عامة، أو نسخ نفس بنية أي مخرج تاني بلا سبب.",
  },
  {
    key: "consistency",
    ar: "الاتساق",
    earns: "نفس المصطلحات ونفس الأرقام في كل الأقسام، ومتوافقة مع مخرجات المراحل السابقة.",
    loses: "رقمين مختلفين لنفس الشيء، أو اسم مختلف لنفس المنتج، أو تعارض مع مخرج سابق.",
  },
  {
    key: "conversion_likelihood",
    ar: "احتمال التحويل",
    earns: "فيه عرض واضح، وسبب للشراء الآن، وخطوة واحدة مفهومة يعملها العميل.",
    loses: "مفيش دعوة لخطوة، أو عرض مبهم، أو خطوات كتير مش مرتبة.",
  },
  {
    key: "compliance",
    ar: "الالتزام",
    earns: "مفيش وعود قانونية أو طبية أو أسعار مخترعة، وكل ادعاء قابل للإثبات.",
    loses: "وعد مطلق، أو ادعاء نتيجة مضمونة، أو سعر أو خصم مش مسجّل في البراند برين.",
  },
];

export type JudgeVerdict = {
  /** One 0-10 score per dimension, keyed by the rubric's own names. */
  dimensions: Record<ScoreKey, number>;
  /** Mean of the ten dimensions, one decimal. This is what the run screen shows as x/10. */
  average: number;
  /** The average as a percentage (0-100), which is what the threshold is expressed in. */
  percent: number;
  notes: string[];
  tokensIn: number;
  tokensOut: number;
};

export type JudgeResult =
  | { ok: true; verdict: JudgeVerdict; tokensIn: number; tokensOut: number }
  | { ok: false; error: string; tokensIn: number; tokensOut: number };

export function judgeInstruction(): string {
  const lines = RUBRIC.map((r, i) => `${i + 1}) ${r.ar} (${r.key})\n   - 9-10 لما: ${r.earns}\n   - بينزل لما: ${r.loses}`);
  return [
    "أنت حَكَم مستقل. مش أنت اللي كتبت المخرج، ومش مسموح تعيد كتابته أو تحسّنه.",
    "مهمتك: تدّي درجة صحيحة من 0 لـ10 لكل بُعد من الأبعاد العشرة، بالأدلة اللي في المخرج نفسه.",
    "",
    "قواعد الحكم:",
    "- المخرج اللي بيسجّل اللي مش عارفه في missing_information مش ناقص — الناقص هو اللي يدّعي معلومة مش موجودة.",
    "- مفيش مجاملة: 9-10 للحاجة الجاهزة للنشر، 5-6 للبداية المعقولة، 0-3 للفقير.",
    "- البراند برين هو المرجع: أي رقم أو حقل مش فيه ومش في المخرج بمصدر = خصم.",
    "- الدرجة رقم صحيح من 0 لـ10 لكل بُعد، مفيش كسور.",
    "",
    "الأبعاد:",
    ...lines,
    "",
    'رجّع JSON واحد بس بالشكل ده: {"dimensions":{"research_accuracy":0,"evidence":0,"logic":0,"brand_fit":0,"audience_fit":0,"business_impact":0,"originality":0,"consistency":0,"conversion_likelihood":0,"compliance":0},"notes":["سبب مختصر لأضعف بُعد","سبب مختصر لأقوى بُعد"]}',
    "notes: من 1 لـ3 عناصر، كل عنصر أقل من 140 حرف، ومفيش أي كلام برة الـJSON.",
  ].join("\n");
}

export function judgeUserPrompt(output: unknown, brandBrain: Array<{ field: string; value: unknown; tag: string }>): string {
  const brain = brandBrain.length
    ? brandBrain.map((f) => `- ${f.field} [${f.tag}]: ${typeof f.value === "string" ? f.value : JSON.stringify(f.value)}`).join("\n")
    : "(البراند برين فاضي)";
  return [
    "البراند برين (المرجع الوحيد للحقيقة):",
    brain,
    "",
    "المخرج المطلوب حكمه:",
    JSON.stringify(output),
  ].join("\n");
}

/** Reads a judge answer into a verdict. Every dimension must be present and in range. */
export function parseVerdict(input: unknown): { verdict: Omit<JudgeVerdict, "tokensIn" | "tokensOut"> } | { error: string } {
  if (typeof input !== "object" || input === null) return { error: "judge_not_an_object" };
  const raw = (input as Record<string, unknown>).dimensions;
  if (typeof raw !== "object" || raw === null) return { error: "judge_missing_dimensions" };
  const source = raw as Record<string, unknown>;
  const dimensions = {} as Record<ScoreKey, number>;
  const invalid: string[] = [];
  for (const dim of SCORE_DIMENSIONS) {
    const value = source[dim.key];
    if (typeof value !== "number" || Number.isNaN(value) || value < 0 || value > 10) {
      invalid.push(dim.key);
      continue;
    }
    dimensions[dim.key] = Math.round(value * 10) / 10;
  }
  if (invalid.length > 0) return { error: `judge_incomplete:${invalid.join(",")}` };

  const values = Object.values(dimensions);
  const average = Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
  const notesRaw = (input as Record<string, unknown>).notes;
  const notes = Array.isArray(notesRaw) ? notesRaw.filter((n): n is string => typeof n === "string").slice(0, 3) : [];
  return { verdict: { dimensions, average, percent: Math.round(average * 10), notes } };
}

/**
 * One judge call, with a single corrective retry when the answer does not fit the
 * shape. A judge that cannot answer is not a pass: the caller marks the stage
 * retryable, so a judge outage never grades a stage as failed work.
 */
export async function judgeOutput(
  args: { output: unknown; brandBrain: Array<{ field: string; value: unknown; tag: string }> },
  deps: { provider: ModelProvider },
): Promise<JudgeResult> {
  let tokensIn = 0;
  let tokensOut = 0;
  const system = judgeInstruction();
  const prompt = judgeUserPrompt(args.output, args.brandBrain);

  const attempt = async (sys: string) => {
    const res = await deps.provider.generate({ system: sys, prompt });
    tokensIn += res.tokensIn;
    tokensOut += res.tokensOut;
    return parseVerdict(extractJson(res.text));
  };

  let parsed: ReturnType<typeof parseVerdict>;
  try {
    parsed = await attempt(system);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err), tokensIn, tokensOut };
  }
  if ("verdict" in parsed) return { ok: true, verdict: { ...parsed.verdict, tokensIn, tokensOut }, tokensIn, tokensOut };

  const corrective = `${system}\n\nإجابتك السابقة اترفضت: ${parsed.error}. رجّع الـJSON بالشكل المطلوب بالظبط، كل الأبعاد العشرة.`;
  try {
    parsed = await attempt(corrective);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err), tokensIn, tokensOut };
  }
  if ("verdict" in parsed) return { ok: true, verdict: { ...parsed.verdict, tokensIn, tokensOut }, tokensIn, tokensOut };
  return { ok: false, error: parsed.error, tokensIn, tokensOut };
}

/** The weakest dimensions, so a refusal can say which ones fell short by name. */
export function weakestDimensions(verdict: JudgeVerdict, count = 2): Array<{ ar: string; score: number }> {
  return RUBRIC.map((r) => ({ ar: r.ar, score: verdict.dimensions[r.key] }))
    .sort((a, b) => a.score - b.score)
    .slice(0, count);
}
