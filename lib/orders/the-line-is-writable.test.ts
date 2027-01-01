// الحارس: تعديل كمية سطر في أوردر عليه كوبون مايفشلش بسبب صلاحية على جدول السطور.
//
// العطل: `landing_order_items` عليها سياسة **قراية** بس، فتحديث السطر بجلسة المستخدم بيرجع صفر صف
// والراوت كان بيقول «جرّب تاني». الأوردر اليدوي (بلا سطور) كان بيعدّي، فالعيب بان كأنه «الكوبون بيكسر
// تعديل الكمية».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/orders/amount/route.ts"), "utf8");

describe("editing a line of an order", () => {
  it("writes the line with the server account, after the order was read with the person's session", () => {
    expect(route).toContain("runWriter()");
    const readAt = route.indexOf('.from("landing_orders")');
    const writeAt = route.indexOf('lineDb.from("landing_order_items")');
    expect(readAt).toBeGreaterThan(-1);
    expect(writeAt).toBeGreaterThan(readAt);
  });

  it("says the database's own reason when the line still refuses", () => {
    expect(route).toContain('humanError(lineWrite.error, "كمية السطر ماتعدلتش');
  });

  it("an unchanged quantity never writes the line: an address edit is not a quantity edit", () => {
    expect(route).toContain("lines.length === 1 && !sameQuantity");
  });

  it("keeps the total in one helper, with the discount and the fee inside it", () => {
    expect(route).toContain("orderAmount({ unitPrice, quantity, shipping, discount, fee })");
  });
});
