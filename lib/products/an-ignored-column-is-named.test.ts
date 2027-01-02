// العمود اللي بيتجاهل بيتقال بالاسم — مش يتساب للتاجر يكتشفه من الداتابيز.
//
// العطل اللي الملف ده بيمنعه: ملف فيه `sku` و`color` و`weird_col` دخل صفّين بنجاح، والشاشة قالت
// «دخل 2 · اترفض 0 من 2» بلا تحذير، والـ`sku` طلع `null` في القاعدة. التاجر افتكر إن الكتالوج اتحفظ
// بأكواده، والحقيقة إن العمود اتجاهل في صمت.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ignoredColumnsNote } from "./csv-import";
import { planImport, summaryLine } from "./csv-import";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("الأعمدة المتجاهلة", () => {
  it("بتتسمى في التقرير، ومابتترفضش الصفوف", () => {
    const plan = planImport({
      bytes: bytes("name,price,sku,color,weird_col\nمنتج أ,100,A-1,أحمر,x\nمنتج ب,200,B-2,أزرق,y\n"),
    });
    expect(plan.accepted.length).toBe(2);
    expect(plan.rejected.length).toBe(0);
    expect(plan.ignoredColumns).toEqual(["color", "weird_col"]);
    // `sku` عمود معروف — فمش من المتجاهلين، وبيوصل للصف.
    expect(plan.ignoredColumns).not.toContain("sku");
    expect(plan.accepted[0]?.sku).toBe("A-1");
    expect(summaryLine({ accepted: 2, rejected: 0, total: 2 }, plan.ignoredColumns)).toContain("أعمدة اتجاهلت: color, weird_col");
  });

  it("ملف كله أعمدة معروفة = مفيش سطر زيادة في التقرير", () => {
    const plan = planImport({ bytes: bytes("name,price,stock\nمنتج,100,5\n") });
    expect(plan.ignoredColumns).toEqual([]);
    expect(summaryLine({ accepted: 1, rejected: 0, total: 1 }, plan.ignoredColumns)).toBe("دخل 1 · اترفض 0 من 1");
  });

  it("الراوت بيرجّع الأعمدة المتجاهلة مع المعاينة", () => {
    const route = require("node:fs").readFileSync("app/api/products/import/route.ts", "utf8") as string;
    expect(route).toContain("ignoredColumns: plan.ignoredColumns");
  });

  // العيب المقيس: المعاينة كانت بتقول «هيدخل 2 · هيترفض 0 من 2» ومفيش سطر عن الأعمدة المتجاهلة —
  // والـAPI كان بيرجّعها في `ignoredColumns`. الحقل مكتوب ومحدش بيقراه في المعاينة.
  it("المعاينة بتقول الأعمدة المتجاهلة قبل الاستيراد، مش بعده بس", () => {
    const page = readFileSync(join(process.cwd(), "app/products/import/page.tsx"), "utf8");
    expect(page).toContain("ignoredColumnsNote(preview?.ignoredColumns ?? [])");
    expect(page).toContain("ignoredColumns?: string[]");
    // نفس الصياغة في المكانين — كاتب واحد.
    const lib = readFileSync(join(process.cwd(), "lib/products/csv-import.ts"), "utf8");
    expect(lib).toContain("export function ignoredColumnsNote");
    expect(lib).toMatch(/summaryLine[\s\S]{0,400}ignoredColumnsNote\(ignoredColumns\)/);
    expect(ignoredColumnsNote(["sku", "weird_col"])).toBe(" · أعمدة اتجاهلت: sku, weird_col");
    expect(ignoredColumnsNote([])).toBe("");
  });
});
