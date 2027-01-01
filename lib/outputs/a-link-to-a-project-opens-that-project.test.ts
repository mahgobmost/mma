// «افتح المخرجات» في شاشة الخطة بيمشي بـ`?id=`، والشاشة كانت بتقرا المشروع من الكوكي بس — فبتفتح مشروع
// تاني وتقول «مفيش تشغيلة» على مشروع فيه تشغيلة. اللينك هو الأصدق، والكوكي بيتبع اللينك مش العكس.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/outputs/page.tsx"), "utf8");
const plan = readFileSync(join(process.cwd(), "app/plan/page.tsx"), "utf8");

describe("لينك المشروع بيفتح المشروع", () => {
  it("شاشة المخرجات بتقرا `id` من اللينك", () => {
    expect(page).toContain("URLSearchParams(window.location.search)");
    expect(page).toContain('.get("id")');
  });

  it("واللينك بيتكتب في الكوكي عشان باقي الشاشات تكمّل عليه", () => {
    expect(page).toContain("writeActiveProject(");
  });

  it("والخطة بتبعت اللينك بالـid", () => {
    expect(plan).toMatch(/\/outputs\/\?id=\$\{projectId\}/);
  });
});
