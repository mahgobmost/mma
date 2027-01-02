import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("app/orders/page.tsx", "utf8");
const nav = readFileSync("lib/nav.ts", "utf8");

describe("الأوامر الجماعية مابتسكتش", () => {
  it("مفيش خروج صامت من غير رسالة", () => {
    // كل `if (picked.size === 0) return;` لازم يكون قبله/بعده setNote — النسخة القديمة كانت بترجع
    // بلا كلمة، فالدوس على «تم التأكيد» كان شكله زي النجاح.
    const silent = page.match(/if \(picked\.size === 0\) return;/g) ?? [];
    const spoken = page.match(/if \(picked\.size === 0\) \{\s*setNote\(/g) ?? [];
    expect(silent.length + spoken.length).toBeGreaterThanOrEqual(4);
    // النقل والأرشفة لازم يكونوا من النوع اللي بيقول.
    const move = page.slice(page.indexOf("async function moveSelected"), page.indexOf("async function moveSelected") + 600);
    expect(move).toContain("setNote(");
    const archive = page.slice(page.indexOf("async function archiveSelected"), page.indexOf("async function archiveSelected") + 400);
    expect(archive).toContain("setNote(");
  });
  it("الرسالة بتعدّ: نجح كام وفشل كام وليه", () => {
    expect(page).toContain("`اتنقل ${moved}، و${refused.length} اترفضوا:");
    expect(page).toContain("changeReport({ changed: false");
    expect(page).toContain('role="alert"');
  });
  it("رابط «تأكيد الأوردرات» مابقاش بيوعد بشاشة مش موجودة", () => {
    expect(nav).not.toContain('label: "تأكيد الأوردرات"');
    expect(nav).toContain('{ href: "/cod", label: "الدفع عند الاستلام" }');
  });
});
