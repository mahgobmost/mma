// The Marketing DSL: a marketing strategy written as objects and actions, readable by a person and
// by a machine.
//
// 69 MARKETING DSL: core objects (business, brand, product, offer, audience, persona, market,
// competitor, campaign, channel, creative, content, landing page, sales funnel, journey stage, kpi,
// experiment), core actions (research, analyze, compare, position, differentiate, generate,
// evaluate, optimize, validate, publish, monitor, improve), and four rules:
//   every action must reference an existing object
//   every workflow starts with research
//   every output must update the brand brain
//   no execution without validation
//
// The rules are checked here, in code, so a program that breaks one is refused before a model is
// called — and the same program renders to text a person can read and edit.

export const OBJECTS = [
  "business",
  "brand",
  "product",
  "offer",
  "audience",
  "persona",
  "market",
  "competitor",
  "campaign",
  "channel",
  "creative",
  "content",
  "landing_page",
  "sales_funnel",
  "journey_stage",
  "kpi",
  "experiment",
] as const;

export type ObjectKind = (typeof OBJECTS)[number];

export const ACTIONS = [
  "research",
  "analyze",
  "compare",
  "position",
  "differentiate",
  "generate",
  "evaluate",
  "optimize",
  "validate",
  "publish",
  "monitor",
  "improve",
] as const;

export type Action = (typeof ACTIONS)[number];

export const OBJECT_TITLES: Record<ObjectKind, string> = {
  business: "البزنس",
  brand: "البراند",
  product: "المنتج",
  offer: "العرض",
  audience: "الجمهور",
  persona: "البيرسونا",
  market: "السوق",
  competitor: "المنافس",
  campaign: "الحملة",
  channel: "القناة",
  creative: "الكرييتيف",
  content: "المحتوى",
  landing_page: "اللاندنج",
  sales_funnel: "قمع البيع",
  journey_stage: "مرحلة الرحلة",
  kpi: "المؤشر",
  experiment: "التجربة",
};

export const ACTION_TITLES: Record<Action, string> = {
  research: "بحث",
  analyze: "تحليل",
  compare: "مقارنة",
  position: "تموضع",
  differentiate: "تمييز",
  generate: "توليد",
  evaluate: "تقييم",
  optimize: "تحسين",
  validate: "تحقق",
  publish: "نشر",
  monitor: "مراقبة",
  improve: "تطوير",
};

/** An object a program may act on: its kind, and the id the actions reference. */
export type DeclaredObject = { id: string; kind: ObjectKind };

export type Instruction = {
  id: string;
  action: Action;
  /** The declared object id this action works on. */
  object: string;
  /** Brand brain fields this step writes. The spec's rule: every output updates the brain. */
  updates?: string[];
  /** The object ids this step checks its own output against. */
  validates?: string[];
  condition?: { when: string; then: Instruction[] } | null;
  loop?: { over: string; as: string; body: Instruction[] } | null;
  /** A reusable template or a workflow this step reuses. */
  template?: string | null;
  workflow?: string | null;
};

export type Program = {
  name: string;
  variables: string[];
  objects: DeclaredObject[];
  instructions: Instruction[];
  templates: string[];
  workflows: string[];
};

export type Problem = { code: string; message: string; at?: string };

const WRITES_BRAIN: Action[] = ["generate", "optimize", "improve", "position", "differentiate"];

/** Everything wrong with a program, named. An empty list means it may compile and run. */
export function programProblems(program: Program): Problem[] {
  const problems: Problem[] = [];
  const objectIds = new Map<string, ObjectKind>();
  for (const object of program.objects) {
    if (!OBJECTS.includes(object.kind)) problems.push({ code: "unknown_object_kind", message: `نوع كائن مش معروف: ${object.kind}`, at: object.id });
    if (objectIds.has(object.id)) problems.push({ code: "duplicate_object", message: `الكائن ${object.id} مكرر`, at: object.id });
    objectIds.set(object.id, object.kind);
  }

  const ids = new Set<string>();
  const walk = (list: Instruction[], path: string): void => {
    for (const step of list) {
      const at = `${path}${step.id}`;
      if (!step.id?.trim()) problems.push({ code: "empty_step_id", message: "خطوة من غير معرّف", at });
      if (ids.has(step.id)) problems.push({ code: "duplicate_step", message: `الخطوة ${step.id} مكررة`, at });
      ids.add(step.id);

      if (!ACTIONS.includes(step.action)) problems.push({ code: "unknown_action", message: `فعل مش معروف: ${step.action}`, at });
      if (!objectIds.has(step.object)) {
        problems.push({ code: "object_not_declared", message: `الخطوة ${step.id} بتشتغل على كائن مش معلن: ${step.object}`, at });
      }
      if (WRITES_BRAIN.includes(step.action) && (step.updates ?? []).length === 0) {
        problems.push({ code: "no_brain_update", message: `الخطوة ${step.id} (${ACTION_TITLES[step.action]}) لازم تكتب في البراند برين`, at });
      }
      for (const validate of step.validates ?? []) {
        if (!objectIds.has(validate)) problems.push({ code: "validates_unknown", message: `الخطوة ${step.id} بتتحقق من كائن مش معلن: ${validate}`, at });
      }
      if (step.template && !program.templates.includes(step.template)) {
        problems.push({ code: "template_unknown", message: `القالب ${step.template} مش في البرنامج`, at });
      }
      if (step.workflow && !program.workflows.includes(step.workflow)) {
        problems.push({ code: "workflow_unknown", message: `سير العمل ${step.workflow} مش في البرنامج`, at });
      }
      if (step.condition) walk(step.condition.then, `${at}/then/`);
      if (step.loop) walk(step.loop.body, `${at}/loop/`);
    }
  };
  walk(program.instructions, "");

  if (program.instructions.length === 0) {
    problems.push({ code: "empty_program", message: "البرنامج فاضي — لازم يبدأ ببحث" });
  } else {
    const first = program.instructions[0]!;
    if (first.action !== "research") {
      problems.push({ code: "must_start_with_research", message: `كل سير عمل يبدأ بالبحث. البرنامج بيبدأ بـ${ACTION_TITLES[first.action]}`, at: first.id });
    }
  }

  // No execution without validation: anything published must have been validated earlier, on the
  // same object, somewhere in the program.
  const validated = new Set<string>();
  const scan = (list: Instruction[]): void => {
    for (const step of list) {
      if (step.action === "validate") {
        validated.add(step.object);
        for (const target of step.validates ?? []) validated.add(target);
      }
      if (step.condition) scan(step.condition.then);
      if (step.loop) scan(step.loop.body);
    }
  };
  scan(program.instructions);
  const publishScan = (list: Instruction[]): void => {
    for (const step of list) {
      if (step.action === "publish" && !validated.has(step.object)) {
        problems.push({ code: "publish_without_validation", message: `الخطوة ${step.id} بتنشر ${step.object} من غير تحقق قبله`, at: step.id });
      }
      if (step.condition) publishScan(step.condition.then);
      if (step.loop) publishScan(step.loop.body);
    }
  };
  publishScan(program.instructions);

  for (const variable of program.variables) {
    if (!variable.trim()) problems.push({ code: "empty_variable", message: "متغيّر من غير اسم" });
  }
  return problems;
}

/**
 * The program as text a person can read and a model can follow: one line per step, nested steps
 * indented, and the object written by its title with its id beside it.
 */
export function renderProgram(program: Program): string {
  const titleOf = (id: string): string => {
    const object = program.objects.find((o) => o.id === id);
    return object ? `${OBJECT_TITLES[object.kind]} (${id})` : id;
  };
  const line = (step: Instruction, depth: number): string[] => {
    const pad = "  ".repeat(depth);
    const writes = (step.updates ?? []).length ? ` → يكتب: ${(step.updates ?? []).join(" · ")}` : "";
    const checks = (step.validates ?? []).length ? ` · يتحقق من: ${(step.validates ?? []).join(" · ")}` : "";
    const out = [`${pad}${ACTION_TITLES[step.action]} ${titleOf(step.object)}${writes}${checks}`];
    if (step.condition) out.push(`${pad}  لو ${step.condition.when}:`, ...step.condition.then.flatMap((s) => line(s, depth + 2)));
    if (step.loop) out.push(`${pad}  لكل ${step.loop.over} كـ${step.loop.as}:`, ...step.loop.body.flatMap((s) => line(s, depth + 2)));
    return out;
  };
  const header = [`# ${program.name}`];
  if (program.variables.length) header.push(`المتغيرات: ${program.variables.join(" · ")}`);
  header.push(`الكائنات: ${program.objects.map((o) => `${OBJECT_TITLES[o.kind]} (${o.id})`).join(" · ")}`);
  return [...header, "", ...program.instructions.flatMap((step) => line(step, 0))].join("\n");
}

/** The steps in the order they run, flattening conditions and loops after their parent. */
export function programSteps(program: Program): Instruction[] {
  const out: Instruction[] = [];
  const walk = (list: Instruction[]): void => {
    for (const step of list) {
      out.push(step);
      if (step.condition) walk(step.condition.then);
      if (step.loop) walk(step.loop.body);
    }
  };
  walk(program.instructions);
  return out;
}
