// «الصفحة مبنية من غير HTML» described a broken page and offered nowhere to go.
//
// A row with no `html` is what the builder stores from the brief before anything is built: a draft. The
// preview screen called it a page with a missing body, so the person read a fault and had no next step.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const screen = readFileSync(join(process.cwd(), "app/landing/page.tsx"), "utf8");

describe("المسودة بتقول إنها مسودة", () => {
  it("الاسم بيقول الحالة، والخطوة اللي بعدها موجودة", () => {
    expect(screen).toContain("مسودة — لسه مفيش صفحة مبنية");
    expect(screen).toContain("/pages/edit/?id=");
    expect(screen).toContain("افتح المحرر وابنيها");
  });

  it("مفيش وصف لصفحة مكسورة", () => {
    // الكلام ممكن يتفضل في تعليق يشرح العيب القديم؛ اللي ممنوع إنه يرجع عنوان على الشاشة.
    expect(screen).not.toContain('title="الصفحة مبنية من غير HTML"');
  });

  it("الصفحة المبنية لسه بتتعرض زي ما هي", () => {
    expect(screen).toContain("srcDoc={row.body.html}");
  });
});

describe("معاينة القوالب", () => {
  const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

  it("الراوت بيقول إيه اللي يعمله المستخدم بدل «source page not found»", () => {
    const route = read("app/api/landing/preview/route.ts");
    expect(route).not.toContain('"source page not found"');
    expect(route).toContain("اعمل صفحة لاندنج من المحرر الأول");
    // The page exists; the source is what is missing. 404 says «اللينك غلط» and sends her hunting a link.
    expect(route).toContain("status: 409");
    expect(route).toContain("مالهاش أرقام مسجّلة");
  });

  it("اللوحة بتعرض جملة الراوت العربي مش رقم الخطأ", () => {
    const panel = read("components/landing-templates.tsx");
    expect(panel).toContain("said && /[\\u0600-\\u06FF]/.test(said)");
    // وزرار معاينة مش شغال مابيتعرضش.
    expect(panel).toContain("{page ? (");
  });
});
