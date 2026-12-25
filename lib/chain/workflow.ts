// Nine stages, and what ships is version two.
//
// The owner's master prompt: Research, Think, Analyze, Challenge, Compare, Generate, Evaluate,
// Improve, Deliver — and deliver v2 instead of v1. So the generator is called twice on purpose:
// once to draft, once to rewrite after a critique, and the second answer is what gets stored.
// A step that cannot produce a critique has not finished, it has stopped.
export const STAGES = [
  "research",
  "think",
  "analyze",
  "challenge",
  "compare",
  "generate",
  "evaluate",
  "improve",
  "deliver",
] as const;

export type Stage = (typeof STAGES)[number];

export type Critique = { critique: string; improvements: string[] };

/** What the critique must name to count: a weakness, and the change that answers it. */
export function parseCritique(text: string): Critique | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: { critique?: unknown; improvements?: unknown };
  try {
    raw = JSON.parse(text.slice(start, end + 1)) as typeof raw;
  } catch {
    return null;
  }
  const critique = typeof raw.critique === "string" ? raw.critique.trim() : "";
  const improvements = Array.isArray(raw.improvements) ? raw.improvements.map((i) => String(i).trim()).filter(Boolean) : [];
  if (!critique || improvements.length === 0) return null;
  return { critique, improvements };
}

export function critiquePrompt(stepTitle: string, draft: string): { system: string; prompt: string } {
  const system = [
    "أنت ناقد تسويقي صارم. مهمتك تلقى الضعف مش تمدح.",
    "ممنوع تقبل أي ادعاء بلا دليل، وممنوع تمرر رقم مش من مصدره، وممنوع تقبل نصيحة عامة.",
    "رجّع JSON بس: {\"critique\":\"...\",\"improvements\":[\"...\"]} — النقد في جملتين، والتحسينات ٣ لـ٥ نقاط قابلة للتنفيذ.",
  ].join("\n");
  const prompt = [`الخطوة: ${stepTitle}`, "", "المسودة:", draft.slice(0, 6000)].join("\n");
  return { system, prompt };
}

export function improvePrompt(stepTitle: string, draft: string, critique: Critique): { system: string; prompt: string } {
  const system = [
    "أنت بتعيد كتابة المخرج بعد نقد. النسخة التانية هي اللي هتتسلم.",
    "لازم تصلّح كل نقطة في النقد، وتفضل محافظ على أسئلة الفريمورك، وممنوع أي رقم أو ادعاء بلا مصدر.",
    "رجّع المخرج الكامل النهائي بس، بدون تعليق على التعديلات.",
  ].join("\n");
  const prompt = [
    `الخطوة: ${stepTitle}`,
    "",
    "المسودة الأولى:",
    draft.slice(0, 5000),
    "",
    "النقد:",
    critique.critique,
    "",
    "التحسينات المطلوبة:",
    ...critique.improvements.map((i, n) => `${n + 1}. ${i}`),
  ].join("\n");
  return { system, prompt };
}

/** The sections the owner requires before anything counts as delivered. */
export function hasRequiredSections(body: string): { risks: boolean; missing: boolean } {
  return { risks: /المخاطر/.test(body), missing: /المعلومات الناقصة/.test(body) };
}
