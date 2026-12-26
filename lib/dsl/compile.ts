// The execution compiler: a marketing instruction plus a prompt definition plus the brain becomes
// the exact calls a model receives.
//
// 71 EXECUTION COMPILER: input is the marketing DSL, the prompt DSL, the brand brain, the knowledge
// graph, memory and frameworks; output is a system prompt, a developer prompt, a task prompt, a
// context package, tool calls, the output schema and the evaluation rules — optimised for quality,
// accuracy, consistency, speed, token efficiency and cost, across more than one model.
//
// What "optimised" means here is narrow and checkable: only the brain fields this step's object
// needs are packed, they are de-duplicated, and they are dropped by relevance when the budget runs
// out — with every dropped key named, so a thin answer can be traced to a thin package instead of
// being blamed on the model.
import type { Instruction, ObjectKind, Program } from "./marketing";
import { ACTION_TITLES, OBJECT_TITLES } from "./marketing";
import { renderPrompt, type PromptDef } from "./prompt";

/** Which brand brain fields each object kind actually needs. A step gets no more than this. */
export const OBJECT_FIELDS: Record<ObjectKind, string[]> = {
  business: ["company.brand_name", "company.business_model", "company.market_type", "company.business_goals"],
  brand: ["company.brand_name", "strategy.mission", "strategy.vision", "strategy.values", "strategy.positioning", "strategy.brand_promise", "strategy.unique_mechanism"],
  product: ["products.products", "company.category"],
  offer: ["offers.offers", "offers.bundles", "offers.guarantees", "offers.pricing_rules", "products.products"],
  audience: ["audience.segments", "audience.pains", "audience.desires", "audience.objections", "audience.language", "audience.awareness"],
  persona: ["audience.persona", "audience.jtbd", "audience.emotional_drivers", "audience.functional_drivers", "audience.trust_signals"],
  market: ["market.trends", "market.seasonality", "market.demand", "market.search_intent", "market.payment_reality", "market.logistics_reality"],
  competitor: ["competitors.competitors", "market.opportunities", "market.threats"],
  campaign: ["campaigns.campaigns", "offers.offers", "audience.segments"],
  channel: ["campaigns.campaigns", "audience.awareness", "market.payment_reality"],
  creative: ["creative.winning_hooks", "creative.winning_angles", "creative.winning_ctas", "creative.formats", "creative.visual_styles", "creative.losing_hooks"],
  content: ["audience.language", "audience.vocabulary", "strategy.personality", "messaging.tone"],
  landing_page: ["offers.offers", "audience.objections", "audience.trust_signals", "creative.winning_ctas", "products.products"],
  sales_funnel: ["offers.offers", "audience.objections", "market.payment_reality", "audience.awareness"],
  journey_stage: ["audience.awareness", "audience.triggers", "audience.objections"],
  kpi: ["company.business_goals", "campaigns.campaigns", "market.payment_reality"],
  experiment: ["creative.winning_hooks", "campaigns.campaigns", "audience.segments"],
};

/** The thirteen fields every stage's answer must carry, as the output contract defines them. */
export const OUTPUT_SCHEMA = [
  "summary",
  "business_goal",
  "reasoning",
  "frameworks_used",
  "confidence",
  "facts",
  "assumptions",
  "missing_information",
  "recommendations",
  "next_agent",
  "brand_brain_updates",
  "quality_score",
  "sources",
] as const;

/** The ten dimensions every output is scored on. */
export const EVALUATION_RULES = [
  "دقة البحث",
  "الدليل",
  "المنطق",
  "اتساق البراند",
  "ملاءمة الجمهور",
  "الأثر على البزنس",
  "الأصالة",
  "الالتزام بالفريمورك",
  "جودة الكوبي",
  "قابلية التنفيذ",
] as const;

export type Compiled = {
  model: string;
  system: string;
  developer: string;
  task: string;
  contextPackage: { key: string; value: string }[];
  dropped: string[];
  toolCalls: { name: string; reason: string }[];
  outputSchema: readonly string[];
  evaluationRules: readonly string[];
  tokenEstimate: number;
  missing_variables: string[];
};

export type CompileInput = {
  program: Pick<Program, "name" | "objects">;
  step: Instruction;
  prompt: PromptDef;
  prompts?: PromptDef[];
  components?: Record<string, string>;
  brain: Record<string, unknown>;
  frameworks?: string[];
  memory?: string[];
  /** A tool is offered only for an action that has to look outside the brain. */
  allowTools?: boolean;
  model: string;
  /** Rough ceiling for the context package, in tokens (4 characters per token). */
  tokenBudget?: number;
};

const text = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === "object" && item !== null ? JSON.stringify(item) : String(item)))
      .join(" · ")
      .trim();
  }
  try {
    return JSON.stringify(value);
  } catch {
    return "";
  }
};

/** The fields this step's object needs, in the order they matter, trimmed to the budget. */
export function contextPackage(
  objectKind: ObjectKind,
  brain: Record<string, unknown>,
  tokenBudget = 1800,
): { kept: { key: string; value: string }[]; dropped: string[] } {
  const wanted = OBJECT_FIELDS[objectKind] ?? [];
  const kept: { key: string; value: string }[] = [];
  const dropped: string[] = [];
  let used = 0;
  const budgetChars = Math.max(0, tokenBudget) * 4;
  for (const key of wanted) {
    const value = text(brain[key]);
    if (!value) {
      dropped.push(key);
      continue;
    }
    if (used + value.length > budgetChars) {
      dropped.push(key);
      continue;
    }
    used += value.length;
    kept.push({ key, value });
  }
  // Anything the object does not ask for is not in the package at all; it is named so a person can
  // see what was left out rather than guessing why the answer is thin.
  for (const key of Object.keys(brain)) {
    if (!wanted.includes(key) && text(brain[key])) dropped.push(key);
  }
  return { kept, dropped: [...new Set(dropped)] };
}

/** The four calls a step becomes, with the schema and the rules it will be judged by. */
export function compileStep(input: CompileInput): Compiled {
  const { step, prompt, brain, model } = input;
  const object = input.program.objects.find((o) => o.id === step.object);
  const objectKind: ObjectKind = object?.kind ?? "business";
  const { kept, dropped } = contextPackage(objectKind, brain, input.tokenBudget ?? 1800);

  const rendered = renderPrompt(
    prompt,
    {
      Brand: text(brain["company.brand_name"]),
      Audience: text(brain["audience.persona"] ?? brain["audience.segments"]),
      Offer: text(brain["offers.offers"]),
      Channel: text(brain["campaigns.campaigns"]),
      JourneyStage: text(brain["audience.awareness"]),
      Language: "العربية المصرية",
      Tone: text(brain["messaging.tone"] ?? brain["strategy.personality"]),
    },
    { prompts: input.prompts, components: input.components },
  );

  const system = [
    `أنت تعمل داخل ${input.program.name}.`,
    rendered.text.split("\n\n").slice(0, 2).join("\n\n"),
  ].join("\n\n");

  const developer = [
    `الفعل: ${ACTION_TITLES[step.action]} · الكائن: ${OBJECT_TITLES[objectKind]} (${step.object})`,
    step.updates?.length ? `هيكتب في البراند برين: ${step.updates.join(" · ")}` : "",
    step.validates?.length ? `يتحقق من: ${step.validates.join(" · ")}` : "",
    input.frameworks?.length ? `الفريموركات المتاحة: ${input.frameworks.join(" · ")}` : "",
    input.memory?.length ? `من الذاكرة: ${input.memory.slice(0, 5).join(" · ")}` : "",
    `الحقول المسموح تقراها: ${(OBJECT_FIELDS[objectKind] ?? []).join(" · ")}`,
    "أي رقم أو ادعاء بلا مصدر يتكتب ASSUMPTION، والمجهول MISSING.",
  ]
    .filter(Boolean)
    .join("\n");

  const task = [
    rendered.text,
    "",
    "## حزمة السياق",
    ...kept.map((entry) => `- ${entry.key}: ${entry.value}`),
    kept.length === 0 ? "- (مفيش حقول متاحة للكائن ده — قول إنها ناقصة بدل ما تخترع)" : "",
    "",
    `## شكل المخرج\nJSON بالمفاتيح: ${OUTPUT_SCHEMA.join(" · ")}`,
    `## التقييم\n${EVALUATION_RULES.join(" · ")}`,
  ]
    .filter((line) => line !== "")
    .join("\n");

  const toolCalls = input.allowTools && (step.action === "research" || step.action === "analyze" || step.action === "compare")
    ? [
        { name: "read_page", reason: "لو المصدر في البرين لينك، اقرا الصفحة نفسها" },
        { name: "search_web", reason: "لو الرقم مش موجود في البرين، دور على مصدر قبل ما تكتبه" },
      ]
    : [];

  const chars = system.length + developer.length + task.length;
  return {
    model,
    system,
    developer,
    task,
    contextPackage: kept,
    dropped,
    toolCalls,
    outputSchema: OUTPUT_SCHEMA,
    evaluationRules: EVALUATION_RULES,
    tokenEstimate: Math.ceil(chars / 4),
    missing_variables: rendered.missing_variables,
  };
}
