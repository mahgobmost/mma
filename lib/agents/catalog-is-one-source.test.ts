// الكتالوج كان في مصدرين في الريبو: `0009` (١٦ مفتاح `agent_8…agent_23`) و`0010` (`stage_1…stage_12`).
// التاني عمره ما اشتغل، والأول كان بيزرع أول مساحة وقت المايغريشن وبس — فكل متجر بعده فضل بصفر وكلاء،
// و«شغّل المشروع» مستحيل يشتغل عليه.
//
// المصدر بقى واحد: `lib/agents/catalog.ts` منسوخ من `agent_catalog` على الحي. الحارس بيثبت الشكل اللي
// اتفقنا عليه، وأي اختلاف في العدد أو المفاتيح بيفشل.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AGENT_CATALOG } from "./catalog";

const root = process.cwd();

describe("كتالوج الوكلاء مصدر واحد", () => {
  it("٢٠ تعريف، مفاتيح `agent_N`، وترتيب ١…٢٠ من غير تكرار", () => {
    expect(AGENT_CATALOG).toHaveLength(20);
    for (const agent of AGENT_CATALOG) expect(agent.key).toMatch(/^agent_\d+$/);
    expect(new Set(AGENT_CATALOG.map((agent) => agent.key)).size).toBe(20);
    expect(AGENT_CATALOG.map((agent) => agent.orderNo).sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it("وكل تعريف له برومبت نصّه مش فاضي", () => {
    for (const agent of AGENT_CATALOG) expect(agent.sourceText.trim().length).toBeGreaterThan(50);
  });

  it("مفيش `stage_*` ولا كتالوج تاني في المايغريشنات", () => {
    const seed10 = readFileSync(join(root, "supabase/migrations/0010_agents_seed_12.sql"), "utf8");
    // الملف باقي كسجل تاريخي، بس لازم يقول إنه متجاوَز ومش مصدر.
    expect(seed10).toContain("متجاوَز");
    expect(seed10).toContain("lib/agents/catalog.ts");
    const seed09 = readFileSync(join(root, "supabase/migrations/0009_agents_seed.sql"), "utf8");
    expect(seed09).toContain("متجاوَز");
  });

  it("ومفيش تعريف `stage_*` جوه الكتالوج نفسه", () => {
    for (const agent of AGENT_CATALOG) expect(agent.key.startsWith("stage_")).toBe(false);
  });
});
