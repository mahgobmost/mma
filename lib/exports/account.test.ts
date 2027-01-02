import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXPORT_SECTIONS, sectionResult, summariseSections } from "./account";

// `noUncheckedIndexedAccess` بيخلي الفهرسة `T | undefined` — الفهرس هنا ثابت ومعروف في التيست.
const SECTION = (at: number) => EXPORT_SECTIONS[at]!;

describe("خطة تصدير الحساب", () => {
  it("كل قسم ليه سقف وسبب مكتوب", () => {
    for (const section of EXPORT_SECTIONS) {
      expect(section.cap).toBeGreaterThan(0);
      expect(section.why.length).toBeGreaterThan(10);
    }
  });

  it("الأقسام اللي فيها بيانات شخصية موجودة", () => {
    const keys = EXPORT_SECTIONS.map((section) => section.key);
    for (const key of ["orders", "order_lines", "returns", "reviews", "carts", "team"]) {
      expect(keys).toContain(key);
    }
  });

  it("الملف مش بيتقرا كامل وهو مقصوص", () => {
    const full = sectionResult(SECTION(3), 10);
    const cut = sectionResult(SECTION(3), SECTION(3).cap);
    expect(full.capped).toBe(false);
    expect(cut.capped).toBe(true);
  });

  it("قسم فشل مش بيتحسب مقصوص — بيتحسب فاشل", () => {
    const failed = sectionResult(SECTION(0), 0, "read failed");
    expect(failed.capped).toBe(false);
    const summary = summariseSections([failed, sectionResult(SECTION(3), SECTION(3).cap)]);
    expect(summary.failed).toEqual(["workspaces"]);
    expect(summary.capped).toEqual(["orders"]);
  });
});

// جدول بلا عمود مساحة مش بيتفلتر بالمساحة.
//
// العطل المقيس: `store_return_items` مالهاش `workspace_id`، والقسم كان بيفلتر بيها → 42703 → القسم
// فاشل → **التصدير كله 500 على كل حساب** (`export_read_failed: ["return_items"]`). الفشل مقفول (مفيش
// ملف ناقص) بس الميزة كانت ميتة.
describe("بنود المرتجع في التصدير", () => {
  it("بتتقرا عن طريق المرتجعات، مش بعمود مساحة مش موجود", () => {
    const items = EXPORT_SECTIONS.find((section) => section.key === "return_items");
    expect(items).toBeTruthy();
    expect(items!.workspaceColumn).toBeNull();
    expect(items!.parentKey).toBe("return_id");
    // والمرتجعات نفسها لسه بتتفلتر بالمساحة — الأب هو اللي بيعرّف المساحة.
    const returns = EXPORT_SECTIONS.find((section) => section.key === "returns");
    expect(returns!.workspaceColumn).toBe("workspace_id");
    // وقسم الأب لازم ييجي قبل الابن، وإلا مفيش ids تتفلتر بيها.
    expect(EXPORT_SECTIONS.findIndex((s) => s.key === "returns")).toBeLessThan(
      EXPORT_SECTIONS.findIndex((s) => s.key === "return_items"),
    );
  });

  it("والمسار بيعرف يفلتر بمفتاح الأب", () => {
    const route = readFileSync(join(process.cwd(), "app/api/account/export/route.ts"), "utf8");
    expect(route).toContain("section.parentKey");
    expect(route).toContain('query.in(section.parentKey, ids)');
  });
});
