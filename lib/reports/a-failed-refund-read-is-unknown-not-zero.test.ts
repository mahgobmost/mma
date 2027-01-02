// قراية مرتجعات فشلت ≠ «مفيش مرتجع». الفرق بينهم فلوس في ملف بيتحمّل ويتبعت لحد.
//
// العطل: خريطة المرتجعات بتتبني من `loadSalesRefunds`، ولما القراية تفشل الخريطة بتفضل فاضية. الملف كان
// بيقرا `get(id) ?? null` ويعتبرها «مفيش مرتجع»، فيكتب صافي = محصّل من غير خصم أي مرتجع — رقم كامل على
// جزء من الحقيقة. الصفر مش بديل المجهول.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { salesCsvCells } from "./sales-csv";

const row = {
  created_at: "2027-01-01T10:00:00Z",
  order_no: "A-1",
  name: "عميل",
  phone: "01000000000",
  governorate: "الجيزة",
  status: "delivered",
  payment_status: "paid",
  total: 1000,
  cod_collected: 1000,
  shipping: 50,
  campaign_source: "حملة",
  source: "حملة",
};

describe("المرتجعات المجهولة في ملف المبيعات", () => {
  it("قراية فشلت: عمود الصافي فاضي، مش المحصّل", () => {
    const cells = salesCsvCells(row as never, null, true);
    // اليوم · رقم · اسم · موبايل · محافظة · حالة · دفع · إجمالي · **محصّل (8) · مرتجع (9) · صافي (10)**.
    expect(cells[8]).toBe(1000);
    expect(cells[10]).toBe("");
  });

  it("قراية نجحت ومفيش مرتجع للأوردر: الصافي = المحصّل", () => {
    expect(salesCsvCells(row as never, null, false)[10]).toBe(1000);
  });

  it("مرتجع معروف: الصافي = المحصّل − المرتجع", () => {
    expect(salesCsvCells(row as never, 400, false)[10]).toBe(600);
  });

  it("الراوت بيبعت علم الفشل، والمهمة بتوقف بدل ما تكتب ملف ناقص", () => {
    const route = readFileSync(join(process.cwd(), "app/api/reports/sales/route.ts"), "utf8");
    expect(route).toContain("refundError !== null");
    const tick = readFileSync(join(process.cwd(), "app/api/jobs/tick/route.ts"), "utf8");
    expect(tick).toContain("export_refunds_failed");
  });
});
