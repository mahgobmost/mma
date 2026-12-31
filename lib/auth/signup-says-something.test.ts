// شاشة التسجيل: كل ضغطة بتنتهي إما بالخطوة اللي بعدها أو بجملة.
//
// صفحة الدخول اتصلحت من نفس العيب بالحرف — `await` بيرمي بيسيب `setBusy(false)` ماوصلوش، فالزرار بيفضل
// «بينشئ…» للأبد ومفيش رسالة. التسجيل كان لسه بالشكل القديم.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/signup/page.tsx"), "utf8");
const submit = page.slice(page.indexOf("async function submit"), page.indexOf("return ("));

describe("التسجيل", () => {
  it("النداء محاط بـtry/catch، والرسالة بتتقال في كل مسار", () => {
    expect(submit).toContain("try {");
    expect(submit).toContain("catch (caught)");
    expect(submit).toContain("humanError(caught");
    expect(submit).toContain("finally {");
    expect(submit).toContain("setBusy(false)");
  });

  it("الزرار بيرجع من «بينشئ» في كل الحالات", () => {
    // One reset, in `finally`: a reset on the happy path alone is exactly the shape that left the button
    // spinning when the call threw.
    const resets = submit.match(/setBusy\(false\)/g) ?? [];
    expect(resets).toHaveLength(1);
    const finallyAt = submit.indexOf("} finally {");
    expect(finallyAt).toBeGreaterThan(-1);
    expect(submit.slice(finallyAt)).toContain("setBusy(false)");
  });
});
