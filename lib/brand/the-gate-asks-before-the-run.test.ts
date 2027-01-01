// البوابة كانت بتسأل أثناء التشغيل: مرحلة تقول «ناقص»، الرن يقف، والمستخدم بدأ واستنى ودفع توكنز على
// مراحل مالهاش لازمة. المطلوب: كل حقل أي مرحلة من العشرين بتقراه يتطلب **قبل** أول نداء.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REQUIRED_FIELDS, fieldsEveryStageNeeds } from "./required-fields";

const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");
const execute = readFileSync(join(process.cwd(), "lib/runs/execute.ts"), "utf8");

describe("الباب بيسأل قبل ما يبدأ", () => {
  it("الحقول اللي المراحل بتقراها من الكود داخلة في المطلوب", () => {
    const fields = fieldsEveryStageNeeds().map((need) => need.field);
    for (const read of ["messaging.banned_words", "messaging.voice_guardrails", "audience.language"]) {
      expect(execute).toContain(`brainValue("${read}")`);
      expect(fields).toContain(read);
    }
  });

  it("وكل حقل مطلوب ليه سبب مكتوب واسم عربي", () => {
    for (const need of REQUIRED_FIELDS) {
      expect(need.why.length).toBeGreaterThan(10);
      expect(need.label.length).toBeGreaterThan(1);
    }
  });

  it("والرفض بيحصل قبل أول نداء، وبيسمّي كل حقل", () => {
    const at = route.indexOf("const missingInputs = fieldsEveryStageNeeds()");
    expect(at).toBeGreaterThan(-1);
    // قبل حلقة المراحل: الرفض مش جوه الحلقة.
    expect(at).toBeLessThan(route.indexOf("for (const [index, agentKey] of order.entries())") === -1 ? route.length : route.indexOf("for (const [index, agentKey] of order.entries())"));
    expect(route).toContain("missingInputs.map((need) => need.label).join");
    expect(route).toContain("why: need.why");
  });
});
