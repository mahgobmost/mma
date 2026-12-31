// ملف التصدير من /dashboard: كل عمود بيقول الحقيقة بلغة التاجر.
//
// كان فيه تلاتة: عمود «الحالة» فيه الكود الإنجليزي (`cancelled`) في ملف كل أعمدة تانية عربية · عمود
// «اللاندنج» فيه UUID خام (`9ba97c9c-…`) — معرّف داخلي مش اسم حد عمله · والملف اسمه `landing-orders`
// والأوردر جاي من المتجر. الجدول على الشاشة كان بيقول التلاتة صح، فالملف بقى يقول نفس الكلام.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/dashboard/page.tsx"), "utf8");

describe("تصدير الأوردرات", () => {
  it("الحالة بالتسمية العربية، مش الكود", () => {
    expect(page).toContain('STATUSES.find((item) => item.key === order.status)?.label');
    expect(page).not.toMatch(/order\.total \?\? "", order\.status,/);
  });

  it("المصدر اسم الصفحة، مش معرّفها", () => {
    expect(page).toContain("landingNames[order.id]");
    expect(page).not.toContain('order.landing_id ?? ""');
    // A manual order says so instead of showing an empty cell.
    expect(page).toContain("أوردر يدوي");
  });

  it("الملف والعمود بيوصفوا المصدر الحقيقي", () => {
    expect(page).toContain("orders-${new Date().toISOString().slice(0, 10)}.csv");
    expect(page).not.toContain("landing-orders-");
    expect(page).toContain('"المصدر"');
    expect(page).not.toContain('"اللاندنج"');
  });

  it("الشيت والـCSV بيستعملوا نفس الصفوف", () => {
    const sheet = page.slice(page.indexOf("const exportSheet"));
    expect(sheet).toContain("orders.map(exportRow)");
  });
});
