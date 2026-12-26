// The Prompt Definition Language: every prompt has the same eleven sections, named variables,
// conditional blocks, reusable components, templates, inheritance and a version.
//
// 70 PROMPT DEFINITION LANGUAGE: role, mission, context, inputs, constraints, reasoning,
// instructions, output format, evaluation, retry rules — and the variables {{Brand}}, {{Audience}},
// {{Offer}}, {{Channel}}, {{JourneyStage}}, {{Language}}, {{Tone}}.
//
// The point of a definition language is that a prompt is not typed freehand: it is a document with a
// shape, it is checked before it is used, and it compiles into a model-ready prompt. A variable with
// no value is reported, never silently left as `{{Brand}}` inside a real call.

export const SECTIONS = [
  "role",
  "mission",
  "context",
  "inputs",
  "constraints",
  "reasoning",
  "instructions",
  "output_format",
  "evaluation",
  "retry_rules",
] as const;

export type Section = (typeof SECTIONS)[number];

export const SECTION_TITLES: Record<Section, string> = {
  role: "الدور",
  mission: "المهمة",
  context: "السياق",
  inputs: "المدخلات",
  constraints: "القيود",
  reasoning: "طريقة التفكير",
  instructions: "التعليمات",
  output_format: "شكل المخرج",
  evaluation: "التقييم",
  retry_rules: "قواعد الإعادة",
};

/** The variables the spec names by hand; a definition may declare more. */
export const SPEC_VARIABLES = ["Brand", "Audience", "Offer", "Channel", "JourneyStage", "Language", "Tone"] as const;

export type PromptDef = {
  id: string;
  version: number;
  /** Another prompt this one inherits from: the child overrides the sections it defines. */
  inherits?: string | null;
  sections: Partial<Record<Section, string>>;
  /** Components this prompt pulls in with {{> name}}. */
  components?: string[];
  /** Variables beyond the spec's seven. */
  variables?: string[];
};

export type Problem = { code: string; message: string };

const VARIABLE = /\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;
const COMPONENT = /\{\{>\s*([A-Za-z0-9_-]+)\s*\}\}/g;
const IF_BLOCK = /\{\{#if\s+([A-Za-z_][A-Za-z0-9_]*)\s*\}\}([\s\S]*?)\{\{\/if\}\}/g;

export function variablesIn(text: string): string[] {
  const out = new Set<string>();
  for (const match of text.matchAll(VARIABLE)) {
    if (match[1] === "if") continue;
    if (match[1]) out.add(match[1]);
  }
  for (const match of text.matchAll(IF_BLOCK)) if (match[1]) out.add(match[1]);
  return [...out];
}

export function componentsIn(text: string): string[] {
  return [...new Set([...text.matchAll(COMPONENT)].map((m) => m[1]).filter((name): name is string => Boolean(name)))];
}

/** The sections a prompt actually has, after inheritance: the parent fills what the child leaves out. */
export function resolvedSections(def: PromptDef, prompts: PromptDef[] = []): Partial<Record<Section, string>> {
  const chain: PromptDef[] = [];
  let cursor: PromptDef | undefined = def;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.unshift(cursor);
    cursor = cursor.inherits ? prompts.find((p) => p.id === cursor?.inherits) : undefined;
  }
  const merged: Partial<Record<Section, string>> = {};
  for (const prompt of chain) {
    for (const section of SECTIONS) {
      const text = prompt.sections[section];
      if (text && text.trim()) merged[section] = text;
    }
  }
  return merged;
}

/**
 * Everything wrong with a definition: a missing section, a variable nobody supplies, a component
 * that does not exist, an inheritance that points at nothing or at itself.
 */
export function promptProblems(
  def: PromptDef,
  known: { prompts?: PromptDef[]; components?: string[]; variables?: string[] } = {},
): Problem[] {
  const problems: Problem[] = [];
  const prompts = known.prompts ?? [];
  const components = new Set(known.components ?? []);
  const variables = new Set([...SPEC_VARIABLES, ...(def.variables ?? []), ...(known.variables ?? [])]);

  if (!def.id?.trim()) problems.push({ code: "empty_id", message: "البرومت من غير معرّف" });
  if (!Number.isFinite(def.version) || def.version < 1) problems.push({ code: "bad_version", message: "النسخة لازم رقم أكبر من صفر" });

  if (def.inherits) {
    if (def.inherits === def.id) problems.push({ code: "inherits_self", message: "البرومت بيورّث من نفسه" });
    else if (!prompts.some((p) => p.id === def.inherits)) problems.push({ code: "inherits_unknown", message: `بيورّث من برومت مش موجود: ${def.inherits}` });
  }

  const merged = resolvedSections(def, prompts);
  for (const section of SECTIONS) {
    if (!(merged[section] ?? "").trim()) problems.push({ code: "section_missing", message: `القسم الناقص: ${SECTION_TITLES[section]}` });
  }

  const text = SECTIONS.map((s) => merged[s] ?? "").join("\n");
  for (const variable of variablesIn(text)) {
    if (!variables.has(variable)) problems.push({ code: "variable_undeclared", message: `المتغير {{${variable}}} مش معلن في البرومت` });
  }
  for (const component of componentsIn(text)) {
    if (!components.has(component)) problems.push({ code: "component_unknown", message: `الكومبوننت {{> ${component}}} مش موجود` });
  }
  for (const component of def.components ?? []) {
    if (!components.has(component)) problems.push({ code: "component_unknown", message: `الكومبوننت ${component} مش موجود` });
  }
  return problems;
}

export type RenderResult = { text: string; missing_variables: string[]; used_components: string[] };

/**
 * The prompt as a model-ready string: inherited sections merged, conditionals resolved, components
 * inlined, variables filled. A variable with no value is reported in `missing_variables` and left
 * out of the text, so a call never goes out with `{{Brand}}` in it.
 */
export function renderPrompt(
  def: PromptDef,
  values: Record<string, string> = {},
  options: { prompts?: PromptDef[]; components?: Record<string, string> } = {},
): RenderResult {
  const merged = resolvedSections(def, options.prompts ?? []);
  const missing = new Set<string>();
  const used = new Set<string>();

  const inline = (text: string): string => {
    let out = text.replace(IF_BLOCK, (_all, name: string, body: string) => ((values[name] ?? "").trim() ? body : ""));
    out = out.replace(COMPONENT, (_all, name: string) => {
      const component = options.components?.[name];
      if (!component) return "";
      used.add(name);
      return component;
    });
    out = out.replace(VARIABLE, (_all, name: string) => {
      if (name === "if") return "";
      const value = (values[name] ?? "").trim();
      if (!value) {
        missing.add(name);
        return "";
      }
      return value;
    });
    return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  };

  const blocks = SECTIONS.map((section) => {
    const body = inline(merged[section] ?? "");
    return body ? `## ${SECTION_TITLES[section]}\n${body}` : "";
  }).filter(Boolean);

  return { text: blocks.join("\n\n"), missing_variables: [...missing], used_components: [...used] };
}

/** The same definition with one section replaced: a new version, never an edit in place. */
export function nextVersion(def: PromptDef, section: Section, text: string): PromptDef {
  return { ...def, version: def.version + 1, sections: { ...def.sections, [section]: text } };
}
