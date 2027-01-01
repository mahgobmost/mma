// «شغّل المشروع» على مساحة جديدة كان بيقف على 409 `agents_missing` — والوكلاء موجودين.
//
// السبب إن الراوت كان بيسأل عن `agent_versions.system_prompt`، والبرومت في النظام كله بيتكتب في
// `source_text`. الحارس ده بيثبت الحاجتين اللي بيمنعوا الرجوع: القراية من العمود اللي المنفّذ بيبعت
// منه، والزرع بيحصل قبل أول تشغيل — واللي مش في الكتالوج بيتقال باسمه بدل ما يتخترع.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_CATALOG } from "./catalog";
import { promptOf, promptsFrom, seedIsEmpty, seedPlan } from "./chain";
import { STAGE_ORDER } from "../runs/dependencies";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

const definitions = AGENT_CATALOG.map((agent) => ({ id: `def-${agent.key}`, key: agent.key }));

const activeVersion = (key: string, extra: Record<string, unknown> = {}) => ({
  id: `ver-${key}`,
  agent_definition_id: `def-${key}`,
  version: 1,
  is_active: true,
  source_text: `برومبت ${key}`,
  system_prompt: null as string | null,
  ...extra,
});

describe("سلسلة المشروع موجودة من أول ضغطة", () => {
  it("البرومبت بيتقرا من نفس العمود اللي المنفّذ بيبعت منه", () => {
    // `execute.ts` بيبعت `agent_versions.source_text` حرفيًا. الراوت كان بيسأل عن `system_prompt`،
    // ومحدش بيكتبه — فكان بيرفض كل وكيل على الحي.
    expect(promptOf({ source_text: "نص البرومبت", system_prompt: null })).toBe("نص البرومبت");
    expect(promptOf({ source_text: "  ", system_prompt: "نص قديم" })).toBe("نص قديم");
    expect(promptOf({ source_text: null, system_prompt: null })).toBe("");

    const route = read("app/api/runs/route.ts");
    // ولا قراية واحدة من العمود اللي محدش بيكتبه — لا في `select` ولا في شرط على النسخة.
    expect(route).not.toContain("agent_versions(system_prompt");
    expect(route).not.toContain("?.system_prompt");
    expect(route).toContain("ensureAgentChain(");
  });

  it("مساحة كل وكلائها بنصوص في `source_text` بس: مفيش وكيل ناقص", () => {
    const versions = AGENT_CATALOG.map((agent) => activeVersion(agent.key));
    expect(promptsFrom(definitions, versions).size).toBe(20);

    const plan = seedPlan([...STAGE_ORDER], definitions, versions);
    expect(seedIsEmpty(plan)).toBe(true);
    expect(plan.unknown).toEqual([]);
  });

  it("ومساحة جديدة بصفر وكلاء: العشرين بيتزرعوا بنسخة شغالة ونص مش فاضي", () => {
    const plan = seedPlan([...STAGE_ORDER], [], []);
    expect(plan.newDefinitions).toHaveLength(20);
    expect(plan.newDefinitions.map((agent) => agent.key).sort()).toEqual(AGENT_CATALOG.map((agent) => agent.key).sort());
    for (const agent of plan.newDefinitions) {
      expect(agent.prompt.trim().length, agent.key).toBeGreaterThan(50);
      expect(agent.name.trim().length, agent.key).toBeGreaterThan(0);
      expect(agent.orderNo, agent.key).toBeGreaterThan(0);
    }
    expect(plan.unknown).toEqual([]);
  });

  it("ووكيل مش في الكتالوج بيتقال باسمه — مش بنخترع له نص", () => {
    const plan = seedPlan(["custom-abc123"], [], []);
    expect(plan.unknown).toEqual(["custom-abc123"]);
    expect(plan.newDefinitions).toEqual([]);
  });

  it("نسخة شغالة نصّها فاضي: بنملا نفس النسخة، مش بنضيف نسخة تانية", () => {
    // فهرس `agent_versions_one_active` فريد على (agent_definition_id) حيث is_active — نسخة تانية
    // شغالة بترمي، فالطريق الوحيد هو ملء اللي موجودة.
    const plan = seedPlan(["agent_8"], [definitions[0]!], [activeVersion("agent_8", { source_text: "" })]);
    expect(plan.fills).toHaveLength(1);
    expect(plan.fills[0]!.versionId).toBe("ver-agent_8");
    expect(plan.newVersions).toEqual([]);
    expect(plan.newDefinitions).toEqual([]);
  });

  it("تعريف موجود ومفيش نسخة شغالة: نسخة بالرقم اللي بعده", () => {
    const plan = seedPlan(["agent_8"], [definitions[0]!], [{ ...activeVersion("agent_8"), version: 3, is_active: false }]);
    expect(plan.newVersions).toHaveLength(1);
    expect(plan.newVersions[0]!.version).toBe(4);
    expect(plan.newVersions[0]!.definitionId).toBe("def-agent_8");
    expect(plan.fills).toEqual([]);
  });

  it("والزرع بيقرا اللي كتبه: الكتابة اللي RLS رفضها بترجع بلا صف", () => {
    const chain = read("lib/agents/chain.ts");
    expect(chain).toContain(".select(\"id,agent_definition_id,version,is_active,source_text,system_prompt\")");
    expect(chain).toContain("update({ source_text: fill.prompt })");
    expect(chain).toContain("seedIsEmpty(plan) ? first : await read()");
    expect(chain).toContain("AGENT_CATALOG");
  });

  it("والفحص اللي على شاشة الوكلاء بيسأل بنفس الدالة", () => {
    // `readiness.ts` كان بيقرا `source_text` لوحده — يعني الحقيقتين كانوا متفرقين. بقى واحد.
    expect(read("lib/agents/readiness.ts")).toContain("promptOf(");
  });

  it("والراوت بيسأل السلسلة قبل ما يرمي `agents_missing`", () => {
    const route = read("app/api/runs/route.ts");
    expect(route.indexOf("ensureAgentChain(")).toBeGreaterThan(-1);
    expect(route.indexOf("ensureAgentChain(")).toBeLessThan(route.indexOf("agents_missing"));
    // والرفض بيقول السبب الحقيقي: وكيل مش في الكتالوج، مش «ابني الوكلاء» لوكلاء مبنيين.
    expect(route).toContain("مش في كتالوج الوكلاء");
  });
});
