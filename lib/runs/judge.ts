// The judge: a second model call that scores an output against the written rubric.
//
// The model that wrote an output never grades it. A self score moves with prompt
// wording, not with output quality; a separate judge reads the same rubric every time
// and scores what is on the page. The gate reads the judge's average, and the writer's
// own `quality_score` is stored next to it so the two can be compared later.
import type { ModelProvider } from "../ai/provider";
import type { SpendPermit } from "../ai/spend";
import { extractJson } from "./json";
import { brainLine } from "./brain-text";
import { SCORE_DIMENSIONS, type ScoreKey } from "./scoring";
import { DIMENSIONS, rubricForAgent, type DimensionKey, type RubricProfile } from "./rubrics";

/** Kept for callers that still read the full dimension list. */
export const RUBRIC = SCORE_DIMENSIONS.map((d) => DIMENSIONS[d.key as DimensionKey]);

export type JudgeVerdict = {
  /** The profile this stage was judged on. */
  rubric: string;
  /** One 0-10 score per dimension of that profile. */
  dimensions: Record<string, number>;
  /** Mean of the ten dimensions, one decimal. This is what the run screen shows as x/10. */
  /** `null` لما مفيش تقييم — مش صفر. */
  average: number | null;
  /** The average as a percentage (0-100), which is what the threshold is expressed in. */
  percent: number | null;
  notes: string[];
  /** False when no second call judged this output: the contract checked it, nothing scored it. */
  judged?: boolean;
  tokensIn: number;
  tokensOut: number;
};

export type JudgeResult =
  /** `raw` هو رد المحكّم زي ما رجع: حكم اتسقط لازم يبقى معاه الأثر اللي اتسقط منه. */
  | { ok: true; verdict: JudgeVerdict; tokensIn: number; tokensOut: number; raw: string }
  | { ok: false; error: string; tokensIn: number; tokensOut: number; raw: string };

export function judgeInstruction(profile: RubricProfile): string {
  const lines = profile.dimensions.map((d, i) => {
    const dim = DIMENSIONS[d.key];
    return `${i + 1}) ${dim.ar} (${dim.key}) — وزنه ${d.weight} من ١٠٠\n   - 9-10 لما: ${dim.earns}\n   - بينزل لما: ${dim.loses}`;
  });
  const shape = profile.dimensions.map((d) => `"${d.key}":0`).join(",");
  return [
    "أنت حَكَم مستقل. مش أنت اللي كتبت المخرج، ومش مسموح تعيد كتابته أو تحسّنه.",
    `المرحلة دي بتتحكم على: ${profile.ar}. ${profile.why}`,
    "مهمتك: تدّي درجة صحيحة من 0 لـ10 لكل بُعد من أبعاد المرحلة دي، بالأدلة اللي في المخرج نفسه.",
    "",
    "قواعد الحكم:",
    "- المخرج اللي بيسجّل اللي مش عارفه في missing_information مش ناقص — الناقص هو اللي يدّعي معلومة مش موجودة.",
    "- مفيش مجاملة: 9-10 للحاجة الجاهزة للنشر، 5-6 للبداية المعقولة، 0-3 للفقير.",
    "- البراند برين هو المرجع: أي رقم أو حقل مش فيه ومش في المخرج بمصدر = خصم.",
    "- الدرجة رقم صحيح من 0 لـ10 لكل بُعد، مفيش كسور.",
    "- ممنوع تدّي درجة لبُعد مش من أبعاد المرحلة دي.",
    "",
    "سقوف إجبارية — دي مش نصايح، دي أقصى درجة مسموحة لما العيب موجود:",
    "- كائن JSON خام جوه أي حقل نصي (شكل {\"مفتاح\": \"قيمة\"}) = أقصى 4 لكل بُعد، ومفيش 9-10.",
    "- كوبي بالفصحى بدل العامية المصرية (اكتشفي، استمتعي، أناقتك، فورًا، يمكنك، خلي إطلالتك) = أقصى 5.",
    "- جملة من غير وسم [FACT] أو [ASSUMPTION] أو [INFERENCE] = أقصى 6.",
    "- رقم مش موجود في البراند برين ومن غير مصدر = أقصى 6.",
    "لو لقيت واحد من دول، اذكر العيب بالحرف في notes ونزّل الدرجة بالسقف — ممنوع تجامل.",
    "",
    "أبعاد المرحلة:",
    ...lines,
    "",
    `رجّع JSON واحد بس بالشكل ده: {"dimensions":{${shape}},"notes":["سبب مختصر لأضعف بُعد","سبب مختصر لأقوى بُعد"]}`,
    "notes: من 1 لـ3 عناصر، كل عنصر أقل من 140 حرف، ومفيش أي كلام برة الـJSON.",
  ].join("\n");
}

/**
 * The output as a person reads it, for the judge.
 *
 * It used to be JSON.stringify(output), so the judge was shown the envelope we require — facts as
 * an array of objects, claims as an array of objects — and it counted that shape as «raw JSON in a
 * text field», the rule that caps every dimension at 4. The rule is about the words a reader sees,
 * so the judge is given the words: the summary, the reasoning, one line per recommendation, and one
 * line per fact or claim with its tag and source beside it.
 */
export function judgeOutputText(output: unknown): string {
  if (typeof output !== "object" || output === null) return String(output);
  const o = output as Record<string, unknown>;
  const lines: string[] = [];
  const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
  const tagged = (list: unknown, label: string): void => {
    if (!Array.isArray(list) || list.length === 0) return;
    lines.push("", `${label}:`);
    for (const item of list) {
      if (typeof item === "string") {
        lines.push(`- ${item}`);
        continue;
      }
      if (typeof item !== "object" || item === null) continue;
      const row = item as Record<string, unknown>;
      const body = text(row.text) || text(row.statement) || text(row.value);
      if (!body) continue;
      const marks = [text(row.tag), text(row.source), row.confidence === undefined || row.confidence === null ? "" : String(row.confidence)]
        .filter((part) => part.length > 0)
        .join(" · ");
      lines.push(marks ? `- ${body} [${marks}]` : `- ${body}`);
    }
  };
  if (text(o.summary)) lines.push("الملخص:", text(o.summary), "");
  if (text(o.business_goal)) lines.push("الهدف:", text(o.business_goal), "");
  if (text(o.reasoning)) lines.push("المنطق:", text(o.reasoning), "");
  tagged(o.facts, "الحقائق");
  tagged(o.claims, "الادعاءات");
  tagged(o.assumptions, "الافتراضات");
  tagged(o.recommendations, "التوصيات");
  tagged(o.missing_information, "المعلومات الناقصة");
  tagged(o.sources, "المصادر");
  const score = o.quality_score;
  if (typeof score === "number") lines.push("", `درجة الكاتب لنفسه: ${score}`);
  const next = text(o.next_agent);
  if (next) lines.push(`المرحلة التالية: ${next}`);
  return lines.join("\n").trim();
}

export function judgeUserPrompt(output: unknown, brandBrain: Array<{ field: string; value: unknown; tag: string }>): string {
  const brain = brandBrain.length
    ? brandBrain.map((f) => brainLine(f.field, f.tag, f.value)).join("\n")
    : "(البراند برين فاضي)";
  return [
    "البراند برين (المرجع الوحيد للحقيقة):",
    brain,
    "",
    "المخرج المطلوب حكمه (نص زي ما القارئ هيشوفه):",
    judgeOutputText(output),
  ].join("\n");
}

/** Reads a judge answer into a verdict. Every dimension of the stage's profile must be present. */
export function parseVerdict(
  input: unknown,
  profile: RubricProfile,
): { verdict: Omit<JudgeVerdict, "tokensIn" | "tokensOut"> } | { error: string } {
  if (typeof input !== "object" || input === null) return { error: "judge_not_an_object" };
  const raw = (input as Record<string, unknown>).dimensions;
  if (typeof raw !== "object" || raw === null) return { error: "judge_missing_dimensions" };
  const source = raw as Record<string, unknown>;
  const dimensions: Record<string, number> = {};
  const invalid: string[] = [];
  let weighted = 0;
  for (const d of profile.dimensions) {
    const value = source[d.key];
    if (typeof value !== "number" || Number.isNaN(value) || value < 0 || value > 10) {
      invalid.push(d.key);
      continue;
    }
    const score = Math.round(value * 10) / 10;
    dimensions[d.key] = score;
    weighted += (score / 10) * d.weight;
  }
  if (invalid.length > 0) return { error: `judge_incomplete:${invalid.join(",")}` };

  const percent = Math.round(weighted);
  const average = Math.round((percent / 10) * 10) / 10;
  const notesRaw = (input as Record<string, unknown>).notes;
  const notes = Array.isArray(notesRaw) ? notesRaw.filter((n): n is string => typeof n === "string").slice(0, 3) : [];
  // Said out loud, not left to be inferred from a missing field: the report and the run
  // screen label a score by this flag, and "absent" used to mean "a judge scored it" — which
  // is exactly how a self-assessment gets printed as an independent verdict.
  return { verdict: { rubric: profile.id, dimensions, average, percent, notes, judged: true } };
}

/**
 * One judge call, with a single corrective retry when the answer does not fit the
 * shape. A judge that cannot answer is not a pass: the caller marks the stage
 * retryable, so a judge outage never grades a stage as failed work.
 */
export async function judgeOutput(
  args: { output: unknown; brandBrain: Array<{ field: string; value: unknown; tag: string }>; agentKey: string },
  deps: { provider: ModelProvider; permit: SpendPermit },
): Promise<JudgeResult> {
  let tokensIn = 0;
  let tokensOut = 0;
  const profile = rubricForAgent(args.agentKey);
  const system = judgeInstruction(profile);
  const prompt = judgeUserPrompt(args.output, args.brandBrain);

  // Zero temperature on the judge only. The writer needs room to write; the judge needs to give
  // the same score to the same work twice, and a verdict that swings sixty points between runs is
  // not a measure of anything.
  // الرد الأخير زي ما رجع. المحكّم بيسقط على حكم مش مفهوم، والرد هو الأثر الوحيد اللي يقول ليه.
  let lastRaw = "";
  const attempt = async (sys: string) => {
    const res = await deps.provider.generate({ system: sys, prompt, temperature: 0 }, deps.permit);
    tokensIn += res.tokensIn;
    tokensOut += res.tokensOut;
    lastRaw = res.text;
    return parseVerdict(extractJson(res.text), profile);
  };

  let parsed: ReturnType<typeof parseVerdict>;
  try {
    parsed = await attempt(system);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err), tokensIn, tokensOut, raw: lastRaw };
  }
  if ("verdict" in parsed) return { ok: true, verdict: { ...parsed.verdict, tokensIn, tokensOut }, tokensIn, tokensOut, raw: lastRaw };

  const corrective = `${system}\n\nإجابتك السابقة اترفضت: ${parsed.error}. رجّع الـJSON بالشكل المطلوب بالظبط، كل أبعاد المرحلة.`;
  try {
    parsed = await attempt(corrective);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err), tokensIn, tokensOut, raw: lastRaw };
  }
  if ("verdict" in parsed) return { ok: true, verdict: { ...parsed.verdict, tokensIn, tokensOut }, tokensIn, tokensOut, raw: lastRaw };
  return { ok: false, error: parsed.error, tokensIn, tokensOut, raw: lastRaw };
}

/** The weakest dimensions, so a refusal can say which ones fell short by name. */
export function weakestDimensions(verdict: JudgeVerdict, count = 2): Array<{ ar: string; score: number }> {
  return Object.entries(verdict.dimensions)
    .map(([key, score]) => ({ ar: DIMENSIONS[key as DimensionKey]?.ar ?? key, score }))
    .sort((a, b) => a.score - b.score)
    .slice(0, count);
}
