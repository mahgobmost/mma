// The tool layer: what an agent may call, and the boundary it may not cross.
//
// The spec asks for a tool layer so a stage can reach out (analyze a site, sync products, read the
// brand brain) instead of answering from memory. A tool with no boundary is worse than no tool: a
// stage that can publish or spend on its own is a stage that can commit the owner to something he
// never approved. So every tool here declares what it touches, and a call is refused unless the
// declaration is satisfied.
//
// Off unless TOOL_LAYER=on: with it off no tool is offered to any stage, and the chain behaves
// exactly as it did before this existed.

/** What a call does to the world. The order matters: a stronger class cannot be covered by a weaker grant. */
export const EFFECTS = ["read", "external", "write", "spend"] as const;
export type Effect = (typeof EFFECTS)[number];

export const EFFECT_STRENGTH: Record<Effect, number> = { read: 0, external: 1, write: 2, spend: 3 };

export const EFFECT_TITLES: Record<Effect, string> = {
  read: "قراءة من حسابنا",
  external: "نداء على موقع برّه",
  write: "كتابة في حسابنا",
  spend: "صرف أو التزام مالي",
};

export type Tool = {
  /** The key a stage names. Stable: it is written into stored calls. */
  key: string;
  /** What it does, in one line, in the words the run screen shows. */
  title: string;
  /** The route or module that actually does the work. Named so the registry cannot drift from the code. */
  route: string;
  effect: Effect;
  /** Inputs the call must carry. A missing one is refused, never defaulted. */
  requires: string[];
  /** What is left behind when it runs. Empty for a pure read. */
  leaves: string;
  /** True when a wrong call is hard to undo, so it needs an approval rather than a grant. */
  irreversible: boolean;
};

/**
 * Every tool is grounded in a route that exists. A tool whose route is missing is refused by
 * `registryProblems()` — the registry may not promise a capability the app does not have.
 */
export const TOOLS: Tool[] = [
  { key: "brain.read", title: "قراءة البراند برين للمشروع", route: "supabase:brand_brain_fields", effect: "read", requires: ["project_id"], leaves: "", irreversible: false },
  { key: "outputs.read", title: "قراءة مخرجات مرحلة سابقة", route: "supabase:stage_outputs", effect: "read", requires: ["run_id", "stage_no"], leaves: "", irreversible: false },
  { key: "assets.list", title: "حصر أصول المشروع", route: "supabase:project_assets", effect: "read", requires: ["project_id"], leaves: "", irreversible: false },
  { key: "site.analyze", title: "تحليل موقع المنافس أو المتجر", route: "POST /api/analyze", effect: "external", requires: ["url"], leaves: "صف تحليل مرتبط بالمشروع", irreversible: false },
  { key: "competitors.scan", title: "مسح المنافسين", route: "POST /api/competitors", effect: "external", requires: ["project_id"], leaves: "صفوف منافسين + مصادر", irreversible: false },
  { key: "search.web", title: "بحث على الويب بمصدر", route: "lib/ai/tools.ts", effect: "external", requires: ["query"], leaves: "نتائج بمصادرها", irreversible: false },
  { key: "products.sync", title: "سحب المنتجات من المتجر", route: "POST /api/products/sync", effect: "external", requires: ["project_id"], leaves: "منتجات محدّثة", irreversible: false },
  { key: "brain.write", title: "كتابة حقل في البراند برين", route: "supabase:brand_brain_fields", effect: "write", requires: ["project_id", "field", "value"], leaves: "نسخة جديدة من البراند برين", irreversible: false },
  { key: "notify.send", title: "إرسال إشعار لصاحب الحساب", route: "lib/notify", effect: "write", requires: ["user_id", "text"], leaves: "إشعار مقروء", irreversible: false },
  { key: "landing.publish", title: "نشر لاندنج", route: "POST /api/landing/publish", effect: "write", requires: ["landing_id"], leaves: "صفحة لايف على لينك عام", irreversible: true },
  { key: "campaign.launch", title: "إطلاق حملة مدفوعة", route: "POST /api/campaign", effect: "spend", requires: ["campaign_id", "budget"], leaves: "حملة بتصرف فلوس", irreversible: true },
];

export const TOOL_BY_KEY: Record<string, Tool> = Object.fromEntries(TOOLS.map((tool) => [tool.key, tool]));

export function toolLayerEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.TOOL_LAYER === "on";
}

/** A grant is the owner saying "this effect, up to this strength". Nothing here creates one. */
export type Grant = { effect: Effect; tools?: string[]; from?: string };

export type CallCheck = { ok: boolean; errors: string[] };

/**
 * Whether a stage may call a tool. Two separate questions: does the owner's grant reach this effect,
 * and is this specific tool inside it. A grant for `write` reaches `read` and `external` — never `spend`.
 */
export function canCall(tool: Tool, grants: Grant[]): CallCheck {
  const errors: string[] = [];
  const covered = grants.some((grant) => {
    const reaches = EFFECT_STRENGTH[grant.effect] >= EFFECT_STRENGTH[tool.effect];
    const names = !grant.tools || grant.tools.includes(tool.key);
    return reaches && names;
  });
  if (!covered) errors.push(`tool_not_granted: ${tool.key} محتاج تفويض ${tool.effect} (${EFFECT_TITLES[tool.effect]}).`);
  // A grant is standing permission; spending is not. A spend tool is never cleared here, whatever the
  // grant says, because the owner approves an amount for a purchase — not "spending" in general.
  if (tool.effect === "spend") {
    errors.push(`tool_needs_approval: ${tool.key} بيصرف، ومحتاج موافقة صاحب الحساب على المبلغ نفسه — مش تفويض.`);
  }
  return { ok: errors.length === 0, errors };
}

/** A call: the tool's key and the arguments the stage passed. */
export type ToolCall = { tool: string; args: Record<string, unknown> };

export function validateCall(call: ToolCall, grants: Grant[], env: Record<string, string | undefined> = process.env): CallCheck {
  if (!toolLayerEnabled(env)) return { ok: false, errors: ["tool_layer_off: طبقة الأدوات مقفولة (TOOL_LAYER مش on)."] };
  const tool = TOOL_BY_KEY[call.tool];
  if (!tool) return { ok: false, errors: [`tool_unknown: ${call.tool} مش أداة معروفة.`] };

  const errors: string[] = [];
  for (const field of tool.requires) {
    const value = call.args?.[field];
    const missing = value === undefined || value === null || (typeof value === "string" && value.trim() === "");
    if (missing) errors.push(`tool_arg_missing: ${tool.key} محتاج ${field}.`);
  }
  errors.push(...canCall(tool, grants).errors);
  return { ok: errors.length === 0, errors };
}

/** The tools a stage may be offered: only what its grants reach, and nothing at all when the layer is off. */
export function toolsFor(grants: Grant[], env: Record<string, string | undefined> = process.env): Tool[] {
  if (!toolLayerEnabled(env)) return [];
  return TOOLS.filter((tool) => canCall(tool, grants).ok);
}

/**
 * The registry must not promise a capability the app does not have. `knownRoutes` is the list of
 * routes and modules that exist; anything else is a broken promise and is reported, not ignored.
 */
export function registryProblems(knownRoutes: string[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const tool of TOOLS) {
    if (seen.has(tool.key)) problems.push(`tool_duplicate: ${tool.key}`);
    seen.add(tool.key);
    const known = tool.route.startsWith("supabase:") || knownRoutes.includes(tool.route) || knownRoutes.includes(tool.route.replace(/^POST /, ""));
    if (!known) problems.push(`tool_route_missing: ${tool.key} بيشاور على ${tool.route}`);
    if (tool.effect !== "read" && !tool.leaves) problems.push(`tool_leaves_unstated: ${tool.key} بيعمل حاجة ومش بيقول بيسيب إيه.`);
  }
  return problems;
}

/** The instruction added to a stage's order only when the layer is on and it has at least one tool. */
export function toolInstruction(tools: Tool[]): string {
  if (!tools.length) return "";
  return [
    "",
    "الأدوات المتاحة لك (استخدمها بدل التخمين، واذكر في reasoning إنك استخدمت الأداة):",
    ...tools.map((tool) => `- ${tool.key} — ${tool.title} (${EFFECT_TITLES[tool.effect]}).`),
    "ممنوع تنادي أداة مش في القايمة دي، وممنوع تخترع نتيجة أداة. الأداة اللي مش في القايمة تتحط في missing_information.",
    "لو محتاج أداة، حطّها في tool_calls: مصفوفة من {tool, args} — اختيارية، واللي مش متفوّض له بيترفض ويتكتب في التقرير.",
  ].join("\n");
}
