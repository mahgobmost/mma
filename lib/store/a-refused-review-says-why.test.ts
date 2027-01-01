// فورم التقييم كان بيبلع الفشل: الـ`finally` بيفكّ الزرار وبس، ومفيش `catch` — فلو الريكوست نفسه فشل
// أو الرد مش JSON، الوعد بيترفض في السكوت والعميل بيبعت تقييم ومش عارف حصل إيه. والرد 500 نفسه كان
// بيوصل من غير رسالة تشرح السبب.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("تقييم مرفوض بيقول ليه", () => {
  it("الفورم بيمسك الفشل، مش بيسيبه يترفض في السكوت", () => {
    const form = read("components/store/review-form.tsx");
    expect(form).toMatch(/catch \{[\s\S]{0,300}setError\(/);
    expect(form).toContain('role="alert"');
  });

  it("الحقل اللي سبب الرفض بيتعلّم", () => {
    const form = read("components/store/review-form.tsx");
    expect(form).toMatch(/aria-invalid=\{error && !orderNo\.trim\(\)/);
    expect(form).toMatch(/aria-invalid=\{error && !phone\.trim\(\)/);
  });

  it("الإدخال من غير RETURNING — مفيش SELECT للزائر على store_reviews", () => {
    const route = read("app/api/store/review/route.ts");
    const at = route.indexOf('.from("store_reviews")');
    const code = route.slice(at, at + 700).split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
    expect(code).not.toContain('.select("id")');
  });

  it("الرسالة بعد النجاح بتقول «هيتنشر بعد المراجعة»", () => {
    expect(read("components/store/review-form.tsx")).toContain("هيتنشر بعد مراجعة المتجر");
  });

  it("0303 في الريبو — صلاحية تنفيذ الدوال لـanon", () => {
    const sql = read("supabase/migrations/0303_anon_can_evaluate_the_storefront_policies.sql");
    expect(sql).toMatch(/grant execute on function public\.workspace_has_storefront/i);
    expect(sql).toMatch(/anon/);
  });
});
