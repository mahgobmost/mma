// «حقل مطلوب ناقص (business_goal) · (reasoning) · (frameworks_used)» — الرد اتقطع عند سقف التوكنز،
// والموديل كتب `facts` قبل الحقول الإلزامية، فالقطع أخد الحقول اللي بدونها المرحلة بتترفض.
//
// القاعدة: الإلزامي النصي الأول، والقوايم بعده — فالقطع يضيع قائمة مش حقل لازم.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OUTPUT_FIELDS } from "./output-contract";
import { contractInstruction } from "./execute";

const contract = contractInstruction();
const execute = readFileSync(join(process.cwd(), "lib/runs/execute.ts"), "utf8");

describe("ترتيب الحقول في العقد", () => {
  it("العقد بيطلب الحقول الإلزامية قبل أي قائمة", () => {
    expect(contract).toContain("business_goal, reasoning");
    expect(contract).toContain("قبل أي قائمة");
  });

  it("والحقول دي فعلاً من حقول العقد", () => {
    for (const field of ["summary", "business_goal", "reasoning"]) expect(OUTPUT_FIELDS).toContain(field);
  });

  it("وbrand_brain_updates بدري قبل القوايم الطويلة", () => {
    // اللي المراحل اللي بعده بتقراه مايضيعش في القطع.
    expect(contract).toContain("brand_brain_updates بعدهم مباشرة");
    expect(contract).toContain("facts, recommendations, sources");
  });

  it("والقاعدة على السلسلة كلها، مش مرحلة واحدة", () => {
    // السطر مكتوب في العقد المشترك اللي كل مرحلة بتاخده.
    const at = execute.indexOf("قبل أي قائمة");
    expect(at).toBeGreaterThan(0);
    const before = execute.lastIndexOf("function contractInstruction", at);
    expect(before).toBeGreaterThan(0);
  });
});
