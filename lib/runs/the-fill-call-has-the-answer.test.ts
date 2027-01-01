// «حقل مطلوب ناقص (business_goal) · (reasoning)» — العقد بيشترط الحقول دي، والنداء اللي بيكمّلها كان:
// (١) بيقول للموديل «سيبه فاضي أو null» للحقول الإلزامية، (٢) وبيتبعت من غير مخرج المرحلة نفسه،
// فالموديل ماكانش قدامه حاجة يكتب منها. الفشل كان مضمون مش عارض.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OUTPUT_FIELDS } from "./output-contract";

const execute = readFileSync(join(process.cwd(), "lib/runs/execute.ts"), "utf8");

describe("نداء الحقول الناقصة", () => {
  const at = execute.indexOf("الحقول الناقصة دي بس");
  const block = execute.slice(at, at + 2200);

  it("بيطلب نص مش فاضي للحقول الإلزامية", () => {
    for (const field of ["summary", "business_goal", "reasoning"]) {
      expect(OUTPUT_FIELDS).toContain(field);
      expect(block).toContain(field);
    }
    expect(block).toContain("نص مش فاضي");
  });

  it("وبيتبعت معاه المخرج السابق — مش البرومبت الأصلي بس", () => {
    expect(block).toContain("المخرج السابق (ناقص):");
    expect(block).toContain("JSON.stringify(parsed)");
  });

  it("وبيحاول مرتين، والتانية بتطلب اللي لسه ناقص بس", () => {
    expect(execute).toContain("fillRound < 2");
    expect(execute).toContain("missingKeys = errors.map(");
  });

  it("ومابيسمحش بالحقل الفاضي كحل", () => {
    // التعليمة نفسها (مش التعليق اللي فوقها) مابتقولش «سيبه فاضي» للحقل الإلزامي.
    const instructions = block.slice(block.indexOf("system: ["), block.indexOf("prompt: ["));
    expect(instructions).not.toContain("سيبه فاضي");
  });
});
