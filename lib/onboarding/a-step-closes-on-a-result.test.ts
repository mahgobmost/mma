// خطوة «المخرجات» كانت بتقفل على وجود صف مخرج، فتتشغيلة موقوفة عند المرحلة الأولى قفلتها والتاجر بيقرا
// «خلص» على شغل ماخلصش. الخطوة بتقفل على تشغيلة ناجحة، والعدّاد بيقول الحقيقة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/onboarding/page.tsx"), "utf8");

describe("خطوة المخرجات", () => {
  it("بتقفل على تشغيلة ناجحة، مش على صف مخرج", () => {
    expect(page).toContain("state.outputs > 0 && state.runs > 0");
  });

  it("وبتقول إن المخرج من تشغيلة موقوفة مش إنجاز", () => {
    expect(page).toContain("تشغيلة موقوفة");
  });

  it("وعدّاد التشغيلات بيعدّ الناجح بس", () => {
    expect(page).toContain('.eq("status", "done")');
  });
});
