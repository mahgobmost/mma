// المخرج بيقول «البراند برين المفروض يتحدّث بكذا» ومحدش بيطبّق: كل تشغيلة بتنتج معرفة بتتكتب على الأرض،
// والتاجر بيدخل البراند برين يلاقي ١ من ٩٦ بعد تشغيلة كاملة ويكتب بإيده اللي النظام لقاه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { planBrainWrites, splitField } from "./brain-updates";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("تطبيق تحديثات البراند برين", () => {
  it("الحقل الفاضي بيتكتب — ده اللي بيحرّك العداد", () => {
    const plan = planBrainWrites([{ field: "market.demand", value: "طلب عالي", tag: "FACT", source: "المرحلة 8" }], []);
    expect(plan.writes).toHaveLength(1);
    expect(plan.writes[0]).toMatchObject({ section: "market", key: "demand", tag: "FACT", source: "المرحلة 8" });
    expect(plan.suggestions).toEqual([]);
  });

  it("والقيمة اللي المستخدم كتبها بإيده ماتتكتبش فوقها", () => {
    const plan = planBrainWrites(
      [{ field: "market.demand", value: "طلب متوسط" }],
      [{ section_key: "market", field_key: "demand", value: "طلب عالي", tag: "FACT", author: "user" }],
    );
    expect(plan.writes).toEqual([]);
    expect(plan.suggestions).toHaveLength(1);
    expect(plan.suggestions[0]!.why).toContain("بإيدك");
  });

  it("والحقل اللي فيه قيمة تانية: اقتراح، مش overwrite صامت", () => {
    const plan = planBrainWrites(
      [{ field: "market.demand", value: "طلب متوسط" }],
      [{ section_key: "market", field_key: "demand", value: "طلب عالي", tag: "INFERENCE", author: "agent" }],
    );
    expect(plan.writes).toEqual([]);
    expect(plan.suggestions[0]!.proposed).toBe("طلب متوسط");
  });

  it("ونفس القيمة = مفيش حاجة تتعمل", () => {
    const plan = planBrainWrites(
      [{ field: "market.demand", value: "طلب عالي" }],
      [{ section_key: "market", field_key: "demand", value: "طلب عالي", tag: "FACT", author: "agent" }],
    );
    expect(plan.writes).toEqual([]);
    expect(plan.suggestions).toEqual([]);
    expect(plan.skipped).toBe(1);
  });

  it("ومفتاح من غير نقطة أو قيمة فاضية مايتكتبش", () => {
    expect(splitField("demand")).toBeNull();
    expect(splitField(".demand")).toBeNull();
    const plan = planBrainWrites([{ field: "demand", value: "x" }, { field: "market.demand", value: "  " }], []);
    expect(plan.writes).toEqual([]);
    expect(plan.skipped).toBe(2);
  });

  it("والراوت بيطبّقها بعد المرحلة وبيرجّع الاقتراحات", () => {
    const route = read("app/api/runs/route.ts");
    expect(route).toContain("planBrainWrites(");
    expect(route).toContain('sb.rpc("bb_write"');
    expect(route).toContain("p_author: \"agent\"");
    expect(route).toContain("brainSuggestions");
    // والوسم الغريب مايتكتبش زي ما هو.
    const plan = planBrainWrites([{ field: "a.b", value: "x", tag: "WHATEVER" }], []);
    expect(plan.writes[0]!.tag).toBe("INFERENCE");
  });
});
