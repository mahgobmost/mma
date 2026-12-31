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
