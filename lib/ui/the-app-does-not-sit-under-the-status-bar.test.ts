// التطبيق edge-to-edge: المحتوى مايدخلش تحت شريط الحالة/زرار التنقل، والأزرار ماتتحددش بالغلط.
//
// العطل اللي الملف ده بيمنعه: في التطبيق (Capacitor) المحتوى بيمتدّ تحت شريط الحالة، وأول سطر في الهيدر
// بيتغطّى؛ وسحب-للتحديث بتاع المتصفح جوه التطبيق بيعمل ريلود بيضيع نص. القيم في المتصفح = صفر، فمفيش
// تغيير في الشكل على الويب.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

describe("لمسة الموبايل", () => {
  it("حشو آمن من كل ناحية على body", () => {
    for (const side of ["top", "bottom", "left", "right"]) {
      expect(css).toContain(`env(safe-area-inset-${side}, 0px)`);
    }
  });

  it("سحب-للتحديث ممنوع جوه التطبيق", () => {
    expect(css).toContain("overscroll-behavior-y: contain");
  });

  it("الأزرار ماتتحددش، والنص العادي لسه بيتحدد", () => {
    const rules = css.slice(css.indexOf("لمسة الموبايل"));
    expect(rules).toContain("user-select: none");
    expect(rules).toContain("-webkit-tap-highlight-color: transparent");
    // مفيش `user-select: none` على body أو على نص عام.
    expect(rules).not.toMatch(/\bbody\s*\{[^}]*user-select:\s*none/);
  });
});
