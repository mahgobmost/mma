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

  it("والـrepair مفيش فيه حلقة مفتوحة: كل نداء ليه حد معلن", () => {
    const repairLines = source.split("\n").filter((line) => line.includes('kind: "repair"'));
    expect(repairLines.length).toBeGreaterThan(0);
    for (const line of repairLines) {
      const literal = /round: (\d+),/.exec(line);
      if (literal) {
        // تحليل، محاولة أخيرة، وتعبئة حقول معروفة — مفيش رقم أعلى من ٤ بمصدر ثابت.
        expect(Number(literal[1])).toBeLessThanOrEqual(4);
      } else {
        // الترقيم المحسوب مسموح للحقول بس (قوايم ومفرد)، ومحدود بعددهم المعلن.
        expect(line).toMatch(/round: 5 \+ quotaIndex \* 2 \+ round|round: 5 \+ quotaRounds \+ scalarIndex/);
      }
    }
    // مفيش حلقة إصلاح حرّة: الحلقتين الموجودتين معلنتين بدورتين وبتوقف.
    expect(source).toContain("for (let round = 0; round < 2 && lines.length < quota.min");
    // وحلقة الدفعات (recommendations) حدها ٥ معلن، وبتقف لما العدد يكمل.
    expect(source).toContain("for (let round = 0; round < 5");
  });
});
