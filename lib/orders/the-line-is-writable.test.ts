// الحارس: تعديل كمية سطر في أوردر (واحد بسطر واحد) بيعدّي، والإجمالي بيتحفظ قبله، والفشل بيرجّع الأوردر.
//
// التاريخ: `landing_order_items` كانت عليها سياسة قراية بس، فالتحديث بجلسة المستخدم بيرجع صفر صف
// والراوت كان بيقول «جرّب تاني». `0309` بيدّي الإديتور INSERT/UPDATE/DELETE، والقيد المؤجّل بيقارن
// إجمالي الأوردر بالسطور عند الـcommit — فترتيب الكتابة بقى جزء من الصحة، مش تفصيلة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/orders/amount/route.ts"), "utf8");

describe("editing a line of an order", () => {
  it("writes the order's total before the line, so the deferred check sees one number", () => {
    const orderWrite = route.indexOf('sb.from("landing_orders").update(patch)');
    const lineWrite = route.indexOf('sb.from("landing_order_items").update({ qty: quantity })');
    expect(orderWrite).toBeGreaterThan(-1);
    expect(lineWrite).toBeGreaterThan(orderWrite);
  });

  it("writes with the person's own session, because 0309 gives an editor the policy", () => {
    expect(route).not.toContain("runWriter");
    expect(route).toContain('sb.from("landing_order_items")');
  });

  it("puts the order back when the line is refused, instead of leaving two different numbers", () => {
    expect(route).toContain("the revert failed");
    expect(route).toContain("total: current.total");
    expect(route).toContain("مفيش حاجة اتغيرت");
  });

  it("says the database's own reason in the log", () => {
    expect(route).toContain("the line was refused");
    expect(route).toContain("humanError(lineWrite.error");
  });

  it("never writes the line when the quantity did not move", () => {
    expect(route).toContain("lines.length === 1 && !sameQuantity");
  });
});
