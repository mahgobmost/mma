// شاشة الدخول: كل ضغطة بتنتهي إما بالداشبورد أو بجملة.
//
// `signInWithPassword` بترجع خطأ بكلمة سر غلط — والحالة دي كان ليها جملة. لكن النداء نفسه ممكن يرمي
// (نت قطع، طلب اتمنع)، والـ`await` اللي بيرمي كان بيسيب الشاشة زي ما هي: مفيش رسالة، مفيش حركة، وضغطة
// شكلها مابتعملش حاجة.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/login/page.tsx"), "utf8");
const submit = page.slice(page.indexOf("async function submit") !== -1 ? page.indexOf("async function submit") : page.indexOf("const submit"));

describe("الدخول", () => {
  it("النداء محاط بـtry/catch، والرسالة بتتقال في كل مسار", () => {
    expect(submit).toContain("try {");
    expect(submit).toContain("catch (caught)");
    expect(submit).toContain("الإيميل أو كلمة السر غير صحيحة.");
    expect(submit).toContain("humanError(caught");
    expect(submit).toContain("finally {");
    expect(submit).toContain("setBusy(false)");
  });

  it("الرسالة معروضة على الشاشة كتنبيه", () => {
    // `ErrorLine` هي اللي بتحمل `role="alert"` — الصفحة بتستدعيها بدل ما تكتب نص أحمر عادي.
    expect(page).toContain("<ErrorLine");
    const kit = readFileSync(join(process.cwd(), "components/ui/kit.tsx"), "utf8");
    expect(kit).toContain('role="alert"');
  });
});
