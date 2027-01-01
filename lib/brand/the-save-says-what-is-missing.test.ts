// زر حفظ الحقل في `/project` كان مفعّل والضغط مابيعملش حاجة: `validateWrite` بترجّع الأسباب، والسبب
// كان بيتبعت لبانر فوق الصفحة — بعيد عن الزرار اللي اتضغط، فاللي واقف على الحقل مش شايف حاجة.
// والقاعدة: الزر مقفول بسبب مكتوب جنبه، أو بيقول السبب عند الضغط.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validateWrite } from "@/lib/brand-brain/rules";

const root = process.cwd();
const page = readFileSync(join(root, "app/project/page.tsx"), "utf8");

describe("حفظ حقل البرين", () => {
  it("الوسم الناقص سبب مكتوب، مش صمت", () => {
    const problems = validateWrite({ tag: "MISSING", source: null, value: "نص" });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join(" ")).toMatch(/وسم|تصنيف/);
  });

  it("الحقيقة من غير مصدر مابتتحفظش، والسبب بيقول كده", () => {
    const problems = validateWrite({ tag: "FACT", source: null, value: "نص" });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join(" ")).toContain("مصدر");
  });

  it("الزر بيقفل بالأسباب، والسبب مكتوب جنبه", () => {
    expect(page).toContain("const problems = [...validateWrite({ tag, source: source || null, value })");
    expect(page).toContain("اختار درجة الثقة");;
    expect(page).toContain("disabled={saving || problems.length > 0}");
    // السبب بقى `ErrorLine` (role="alert") بدل نص أحمر عادي — نفس المكان جنب الزرار.
    expect(page).toContain("{problems.length ? <ErrorLine>");
    // والسبب مش سايب على بانر الصفحة لوحده.
    expect(page).toContain("title={problems.length ? problems[0] : undefined}");
  });
});
