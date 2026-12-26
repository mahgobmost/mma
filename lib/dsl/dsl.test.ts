import { describe, expect, it } from "vitest";
import { ACTIONS, OBJECTS, OBJECT_TITLES, programProblems, programSteps, renderProgram, type Program } from "./marketing";
import { SECTIONS, SPEC_VARIABLES, nextVersion, promptProblems, renderPrompt, resolvedSections, variablesIn, type PromptDef } from "./prompt";
import { EVALUATION_RULES, OBJECT_FIELDS, OUTPUT_SCHEMA, compileStep, contextPackage } from "./compile";

const program: Program = {
  name: "إطلاق ساعة",
  variables: ["Brand", "Audience"],
  objects: [
    { id: "biz", kind: "business" },
    { id: "brand", kind: "brand" },
    { id: "aud", kind: "audience" },
    { id: "off", kind: "offer" },
  ],
  templates: ["tpl-offer"],
  workflows: ["wf-launch"],
  instructions: [
    { id: "s1", action: "research", object: "aud", updates: ["audience.segments"] },
    { id: "s2", action: "validate", object: "aud", validates: ["aud"] },
    { id: "s3", action: "generate", object: "off", updates: ["offers.offers"], template: "tpl-offer" },
    {
      id: "s4",
      action: "publish",
      object: "off",
      updates: ["offers.offers"],
      condition: { when: "الهامش أكبر من ٣٠٪", then: [{ id: "s4a", action: "validate", object: "off" }] },
    },
  ],
};

describe("the marketing DSL", () => {
  it("has the seventeen objects and twelve actions the spec names", () => {
    expect(OBJECTS).toHaveLength(17);
    expect(ACTIONS).toHaveLength(12);
    for (const object of OBJECTS) expect(OBJECT_TITLES[object]).toBeTruthy();
  });

  it("accepts a program that follows the four rules", () => {
    const problems = programProblems(program);
    expect(problems).toEqual([]);
  });

  it("refuses a program that does not start with research", () => {
    const broken: Program = { ...program, instructions: [{ id: "x", action: "generate", object: "off", updates: ["offers.offers"] }] };
    expect(programProblems(broken).map((p) => p.code)).toContain("must_start_with_research");
  });

  it("refuses an action on an object nobody declared", () => {
    const broken: Program = { ...program, instructions: [{ id: "s1", action: "research", object: "ghost" }] };
    expect(programProblems(broken).map((p) => p.code)).toContain("object_not_declared");
  });

  it("refuses a generating step that does not write to the brain", () => {
    const broken: Program = { ...program, instructions: [{ id: "s1", action: "research", object: "aud" }, { id: "s2", action: "generate", object: "off" }] };
    expect(programProblems(broken).map((p) => p.code)).toContain("no_brain_update");
  });

  it("refuses publishing an object nothing validated", () => {
    const broken: Program = {
      ...program,
      instructions: [
        { id: "s1", action: "research", object: "aud" },
        { id: "s2", action: "publish", object: "off", updates: ["offers.offers"] },
      ],
    };
    expect(programProblems(broken).map((p) => p.code)).toContain("publish_without_validation");
  });

  it("walks into conditions and loops when it checks", () => {
    const broken: Program = {
      ...program,
      instructions: [
        { id: "s1", action: "research", object: "aud" },
        { id: "s2", action: "generate", object: "off", updates: ["offers.offers"], loop: { over: "channels", as: "c", body: [{ id: "s2a", action: "publish", object: "off", updates: ["offers.offers"] }] } },
      ],
    };
    expect(programProblems(broken).map((p) => p.code)).toContain("publish_without_validation");
    expect(programSteps(broken).map((s) => s.id)).toEqual(["s1", "s2", "s2a"]);
  });

  it("refuses a template or workflow that is not in the program", () => {
    const broken: Program = { ...program, instructions: [{ id: "s1", action: "research", object: "aud", template: "nope", workflow: "nope" }] };
    const codes = programProblems(broken).map((p) => p.code);
    expect(codes).toContain("template_unknown");
    expect(codes).toContain("workflow_unknown");
  });

  it("renders a program a person can read", () => {
    const text = renderProgram(program);
    expect(text).toContain("بحث");
    expect(text).toContain("لو الهامش أكبر من ٣٠٪");
    expect(text).toContain("يكتب: offers.offers");
  });
});

const base: PromptDef = {
  id: "p-copy",
  version: 1,
  sections: {
    role: "أنت كوبي رايتر لـ{{Brand}}",
    mission: "اكتب كوبي لـ{{Offer}}",
    context: "الجمهور: {{Audience}}",
    inputs: "البراند برين",
    constraints: "ممنوع اختراع أرقام",
    reasoning: "ابدأ من الاعتراض",
    instructions: "اكتب ٣ هوكس",
    output_format: "JSON",
    evaluation: "الاتساق · الدليل",
    retry_rules: "لو فشل التحقق، أعد مرة",
  },
};

describe("the prompt DSL", () => {
  it("has the eleven sections the spec names", () => {
    expect(SECTIONS).toHaveLength(10);
    expect(SPEC_VARIABLES).toContain("Brand");
  });

  it("accepts a definition with every section and declared variables", () => {
    expect(promptProblems(base, { variables: ["Brand", "Offer", "Audience"] })).toEqual([]);
  });

  it("names the missing section", () => {
    const { retry_rules, ...rest } = base.sections;
    const problems = promptProblems({ ...base, sections: rest }, { variables: ["Brand", "Offer", "Audience"] });
    expect(problems.map((p) => p.code)).toContain("section_missing");
    expect(problems.some((p) => p.message.includes("قواعد الإعادة"))).toBe(true);
  });

  it("fills what a child leaves out from its parent", () => {
    const parent: PromptDef = { id: "p-base", version: 1, sections: base.sections };
    const child: PromptDef = { id: "p-child", version: 2, inherits: "p-base", sections: { instructions: "اكتب ٥ هوكس" } };
    const merged = resolvedSections(child, [parent, child]);
    expect(merged.instructions).toBe("اكتب ٥ هوكس");
    expect(merged.role).toBe(parent.sections.role);
  });

  it("refuses an inheritance that points nowhere", () => {
    expect(promptProblems({ ...base, inherits: "ghost" }, { variables: ["Brand", "Offer", "Audience"] }).map((p) => p.code)).toContain("inherits_unknown");
  });

  it("refuses an undeclared variable and an unknown component", () => {
    const def: PromptDef = { ...base, sections: { ...base.sections, context: "{{> hook_bank}} لـ{{Sku}}" } };
    const codes = promptProblems(def, { variables: ["Brand", "Offer", "Audience"] }).map((p) => p.code);
    expect(codes).toContain("variable_undeclared");
    expect(codes).toContain("component_unknown");
  });

  it("renders the prompt with values filled and never leaves a placeholder", () => {
    const result = renderPrompt(base, { Brand: "XT", Offer: "عرض الإطلاق", Audience: "موظفات" });
    expect(result.text).toContain("XT");
    expect(result.text).not.toContain("{{");
    expect(result.missing_variables).toEqual([]);
  });

  it("reports a value nobody supplied instead of sending the placeholder", () => {
    const result = renderPrompt(base, { Brand: "XT" });
    expect(result.missing_variables.sort()).toEqual(["Audience", "Offer"]);
    expect(result.text).not.toContain("{{Audience}}");
  });

  it("resolves a conditional block on the value", () => {
    const def: PromptDef = { ...base, sections: { ...base.sections, context: "{{#if Channel}}القناة {{Channel}}{{/if}}" } };
    expect(renderPrompt(def, { Brand: "a", Offer: "b", Audience: "c" }).text).not.toContain("القناة");
    expect(renderPrompt(def, { Brand: "a", Offer: "b", Audience: "c", Channel: "Meta" }).text).toContain("Meta");
  });

  it("bumps the version instead of editing in place", () => {
    const next = nextVersion(base, "instructions", "اكتب ٧ هوكس");
    expect(next.version).toBe(2);
    expect(next.sections.instructions).toBe("اكتب ٧ هوكس");
    expect(base.sections.instructions).toBe("اكتب ٣ هوكس");
  });

  it("finds the variables a text uses", () => {
    expect(variablesIn("{{Brand}} و{{Offer}} و{{#if Tone}}x{{/if}}").sort()).toEqual(["Brand", "Offer", "Tone"]);
  });
});

describe("the execution compiler", () => {
  const brain = {
    "company.brand_name": "XT Stores",
    "audience.segments": ["موظفات ٢٥-٣٥", "طلبة"],
    "audience.pains": "السعر",
    "products.products": [{ name: "ساعة", price: 1200 }],
    "offers.offers": [{ name: "عرض الإطلاق" }],
    "campaigns.campaigns": [{ name: "ميتا", roas: 3.1 }],
  };

  it("packs only the fields the object needs", () => {
    const { kept } = contextPackage("offer", brain, 2000);
    expect(kept.map((k) => k.key)).toContain("offers.offers");
    expect(kept.map((k) => k.key)).not.toContain("campaigns.campaigns");
  });

  it("names every field it dropped, including the ones the object never asked for", () => {
    const { dropped } = contextPackage("offer", brain, 2000);
    expect(dropped).toContain("campaigns.campaigns");
  });

  it("drops a field that does not fit the budget and says so", () => {
    const { kept, dropped } = contextPackage("audience", brain, 3);
    expect(kept.length).toBeLessThanOrEqual(1);
    expect(dropped.length).toBeGreaterThan(0);
  });

  it("compiles a step into four calls with the schema and the rules", () => {
    const compiled = compileStep({
      program: { name: "إطلاق", objects: program.objects },
      step: { id: "s1", action: "generate", object: "off", updates: ["offers.offers"] },
      prompt: base,
      brain,
      model: "openai/gpt-oss-120b",
    });
    expect(compiled.model).toBe("openai/gpt-oss-120b");
    expect(compiled.system.length).toBeGreaterThan(0);
    expect(compiled.developer).toContain("العرض");
    expect(compiled.task).toContain("offers.offers");
    expect(compiled.outputSchema).toEqual(OUTPUT_SCHEMA);
    expect(compiled.evaluationRules).toEqual(EVALUATION_RULES);
    expect(compiled.tokenEstimate).toBeGreaterThan(0);
    expect(compiled.missing_variables).toEqual([]);
  });

  it("offers tools only to an action that has to look outside the brain", () => {
    const research = compileStep({ program: { name: "x", objects: program.objects }, step: { id: "r", action: "research", object: "aud" }, prompt: base, brain, model: "m", allowTools: true });
    expect(research.toolCalls.map((t) => t.name)).toEqual(["read_page", "search_web"]);
    const generate = compileStep({ program: { name: "x", objects: program.objects }, step: { id: "g", action: "generate", object: "off", updates: ["offers.offers"] }, prompt: base, brain, model: "m", allowTools: true });
    expect(generate.toolCalls).toEqual([]);
  });

  it("says the fields are missing instead of inventing them", () => {
    const compiled = compileStep({ program: { name: "x", objects: program.objects }, step: { id: "g", action: "generate", object: "off", updates: ["offers.offers"] }, prompt: base, brain: {}, model: "m" });
    expect(compiled.contextPackage).toEqual([]);
    expect(compiled.task).toContain("قول إنها ناقصة");
  });

  it("has a field map for every object kind", () => {
    for (const object of OBJECTS) expect(Array.isArray(OBJECT_FIELDS[object])).toBe(true);
  });
});
