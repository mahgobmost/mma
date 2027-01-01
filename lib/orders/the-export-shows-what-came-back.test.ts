// The file a merchant takes to their accountant said «تم الدفع» on an order whose money had come back.
//
// Measured on the live build: order #1 had a refunded return of 399, the dashboard read «متحصّل ٠ · مردود
// ٣٩٩», and the CSV row read «تم الدفع» with no column for what was refunded — so the file said 798 was
// collected where 399 came in. «الدولة» was a column with nothing in it on every row.
//
// والملف نفسه كان بيصدّر **الصفحة المعروضة** (16 صف على 16) مش كل المطابق — فالتصدير بقى على السيرفر،
// والاختبارات دي بتحرس نفس القواعد في مكانها الجديد.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/orders/export/route.ts"), "utf8");
const page = readFileSync(join(root, "app/orders/page.tsx"), "utf8");
const fn = page.slice(page.indexOf("async function exportCsv"), page.indexOf("const activeTab"));
const stream = readFileSync(join(root, "app/api/reports/csv-export.ts"), "utf8");

describe("تصدير الأوردرات", () => {
  it("المردود والصافي في الملف، والدولة اتشالت", () => {
    expect(route).toContain('"المردود"');
    expect(route).toContain('"الصافي"');
    expect(route).not.toContain('"الدولة"');
  });

  it("بيقرا المرتجعات المردودة للأوردرات اللي بيصدّرها", () => {
    expect(route).toContain('.from("store_returns")');
    expect(route).toContain('.eq("status", "refunded")');
    expect(route).toContain('.in("order_id"');
  });

  it("حالة الدفع بتحسب الصافي، بدالة واحدة مش بنص مكتوب في الشاشة", () => {
    // التسميات مكانها `paymentStateWithRefunds` — التصدير بيسألها بدل ما يكتب نسخة تانية من القاعدة.
    expect(route).toContain("paymentStateWithRefunds(");
    // الصافي = محصّل − مردود (تعريف `0324`)، مش إجمالي − مردود: الإجمالي قيمة طلبات مش فلوس دخلت.
    expect(route).toContain("roundMoney(collected - refunded)");
  });

  it("BOM موجود، والملف بيتولّد وهو بيتبعت", () => {
    // Arabic in Excel on Windows needs the byte-order mark; without it the file opens as gibberish.
    expect(stream).toContain("\\uFEFF");
    expect(route).toContain("csvStream<");
  });
});

describe("التصدير بيصدّر كل المطابق، مش الصفحة", () => {
  it("القراية من نفس دالة الجدول — الفلترة مش مكتوبة مرتين", () => {
    expect(route).toContain('rpc("orders_page"');
    expect(route).toContain("p_workspace_id: workspaceId");
  });

  it("العدد بيتقال قبل التنزيل، والملف بيحتوي عليه", () => {
    expect(route).toContain('"X-Total-Rows"');
    expect(route).toContain('count') ;
    expect(fn).toContain("&count=1");
    expect(fn).toContain("بيتجهّز — ${total} أوردر");
    expect(fn).toContain("setExported({ rows: total, name })");
  });

  it("الصفحة مابتبنيش الملف من الصفوف المعروضة", () => {
    // ده العيب الأصلي: `rows` هي صفحة الجدول، والملف كان بيتكتب منها.
    expect(fn).not.toContain("rows.map(");
    expect(fn).toContain("/api/orders/export?");
  });
});
