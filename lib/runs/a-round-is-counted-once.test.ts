// رقم الجولة في `stage_calls` كان بيبدأ من جديد جوه كل حلقة: حقلين في نفس المرحلة بيتعبّوا في نفس
// الوقت، فالاتنين بيسجلوا `round=5` — واللي بيعدّ الجولات بيشوف جولتين بس مكان أربعة، أو بيظن إن
// الـrepair لعب ٥ مرات. الرقم لازم يعدّ على مستوى المرحلة، والترتيب هو ترتيب النداء.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "lib/runs/execute.ts"), "utf8");

describe("رقم الجولة بيتعدّ مرة واحدة", () => {
  it("التعبئة بتاخد رقمها من ترتيب الحقل، مش من ٥ ثابتة", () => {
    expect(source).toContain("for (const [quotaIndex, quota] of quotas.entries())");
    expect(source).toContain("round: 5 + quotaIndex * 2 + round");
    expect(source).not.toContain("round: 5 + round");
  });

  it("ودورتين لكل حقل، وبعدها وقوف بسبب مكتوب", () => {
    expect(source).toContain("for (let round = 0; round < 2 && lines.length < quota.min; round += 1)");
  });

  it("والفراغ بيقول أنهي حقل، مش كلمة واحدة", () => {
    expect(source).toContain("`list_top_up_empty:${quota.field}`");
  });

  it("والـrepair مقفول على محاولتين: تحليل، وبعدها محاولة أخيرة", () => {
    const repairs = source.match(/kind: "repair", round: (\d)/g) ?? [];
    expect(repairs.length).toBeGreaterThan(0);
    // مفيش جولة إصلاح رقمها فوق ٤ — يعني مفيش حلقة إصلاح مفتوحة.
    for (const match of repairs) {
      const round = Number(match.split("round: ")[1]);
      expect(round).toBeLessThanOrEqual(4);
    }
  });
});
