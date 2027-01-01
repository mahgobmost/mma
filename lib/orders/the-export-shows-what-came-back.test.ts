// The file a merchant takes to their accountant said «تم الدفع» on an order whose money had come back.
//
// Measured on the live build: order #1 had a refunded return of 399, the dashboard read «متحصّل ٠ · مردود
// ٣٩٩», and the CSV row read «تم الدفع» with no column for what was refunded — so the file said 798 was
// collected where 399 came in. «الدولة» was a column with nothing in it on every row.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/orders/page.tsx"), "utf8");
const fn = page.slice(page.indexOf("async function exportCsv"), page.indexOf("const activeTab"));

describe("تصدير الأوردرات", () => {
  it("المردود والصافي في الملف، والدولة اتشالت", () => {
    expect(fn).toContain('"المردود"');
    expect(fn).toContain('"الصافي"');
    expect(fn).not.toContain('"الدولة"');
  });

  it("بيقرا المرتجعات المردودة للأوردرات اللي بيصدّرها", () => {
    expect(fn).toContain('.from("store_returns")');
    expect(fn).toContain('.eq("status", "refunded")');
    expect(fn).toContain('.in("order_id"');
  });

  it("حالة الدفع بتحسب الصافي، بدالة واحدة مش بنص مكتوب في الشاشة", () => {
    // التسميات مكانها `paymentStateWithRefunds` — التصدير بيسألها بدل ما يكتب نسخة تانية من القاعدة.
    expect(fn).toContain("paymentStateWithRefunds(");
    // الصافي = محصّل − مردود (تعريف `0324`)، مش إجمالي − مردود: الإجمالي قيمة طلبات مش فلوس دخلت.
    expect(fn).toContain("roundMoney(collected - refunded)");
  });

  it("BOM موجود، والعدّاد بيقول هيصدّر كام", () => {
    // Arabic in Excel on Windows needs the byte-order mark; without it the file opens as gibberish.
    expect(fn).toContain("\\uFEFF");
    // العدّاد بقى في سطر التأكيد بعد ما الملف ينزل («الملف اتنزّل — N أوردر»)، مش في سطر بيقول
    // «هيصدّر» قبل ما يحصل حاجة.
    expect(fn).toContain("setExported({ rows: rows.length");
  });
});
