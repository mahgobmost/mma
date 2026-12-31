// كارت المنتج اللي مالوش صورة كان بيعرض الاسم مرتين.
//
// البلاسهولدر كان بيحط الاسم كامل جوه الإطار، والكارت بيطبع نفس الاسم تحته كعنوان — نفس الكلمتين مرتين
// على نفس الكارت. الحرف الأول هو اللي بيملأ الفراغ؛ الاسم مكانه تحت الصورة.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const image = readFileSync(join(process.cwd(), "components/store/product-image.tsx"), "utf8");

describe("بلاسهولدر صورة المنتج", () => {
  it("بيعرض أول حرف بس، مش الاسم كامل", () => {
    const placeholder = image.slice(image.indexOf(") : ("), image.indexOf("</div>\n  );"));
    expect(placeholder).toContain("{initial}");
    expect(placeholder).not.toContain("{name}");
  });

  it("الحرف مخفي عن قارئ الشاشة، والـalt فاضي لما الاسم جنبه", () => {
    expect(image).toContain('aria-hidden="true"');
    expect(image).toContain('alt={alt ?? ""}');
  });
});
