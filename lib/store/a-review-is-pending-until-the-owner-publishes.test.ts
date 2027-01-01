// التقييم بيتكتب `pending` ومابيظهرش في المتجر غير لما صاحب المتجر ينشره.
//
// كان الراوت بيكتب بمفتاح الخدمة وبيحط `status: 'published'` بنفسه — يعني أي زائر يكتب أي حاجة على
// متجر شغّال وتظهر فورًا. السياسة `store_reviews_anon_insert` بتولّد `pending` بالقصد، ومفتاح الخدمة
// كان بيتخطاها. الاختبار ده بيثبت التلاتة: الكتابة بمفتاح عام و`pending`، والمتجر بيقرا المنشور بس،
// وصاحب المتجر هو اللي بينشر.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("التقييم مستني نشر صاحب المتجر", () => {
  it("الراوت بيكتب بمفتاح عام وبـpending", () => {
    const route = read("app/api/store/review/route.ts");
    expect(route).toContain("publicWriter()");
    expect(route).toContain('status: "pending"');
    expect(route).not.toContain('status: "published"');
    // ولا طلب للصف المرجوع: الزائر مالوش قراية على الجدول، والطلب بيفشل بعد إدخال ناجح.
    const at = route.indexOf('.from("store_reviews")');
    expect(at).toBeGreaterThan(-1);
    // بدون التعليقات: التعليق نفسه بيشرح ليه مفيش `.select("id")`، فذكرها فيه مش مخالفة.
    const code = route.slice(at, at + 700).split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
    expect(code).not.toContain('.select("id")');
  });

  it("المتجر بيعرض المنشور بس", () => {
    const page = read("app/s/[slug]/p/[id]/page.tsx");
    expect(page).toMatch(/\.eq\("status", "published"\)/);
  });

  it("صاحب المتجر هو اللي بينشر أو يخفي", () => {
    const page = read("app/reviews/page.tsx");
    expect(page).toMatch(/status: next/);
    expect(page).toMatch(/row\.status === "published" \? "hidden" : "published"/);
  });

  it("العميل بيقرا إن تقييمه هيتنشر بعد المراجعة، مش إنه اتنشر", () => {
    const form = read("components/store/review-form.tsx");
    expect(form).toContain("هيتنشر بعد مراجعة المتجر");
    expect(form).not.toContain("اتسجل وظهر على الصفحة");
  });
});
