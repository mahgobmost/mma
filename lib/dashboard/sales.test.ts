// The dashboard's average divides live money by live orders, and says what it kept out.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { salesTotals } from "./sales";

describe("what the sales card calls money", () => {
  it("does not let a cancelled order raise the revenue or the average", () => {
    const totals = salesTotals([
      { status: "delivered", total: 600 },
      { status: "delivered", total: 400 },
      // The defect: this one used to be added to «إجمالي المبيعات» and divided into the average.
      { status: "cancelled", total: 5000 },
    ]);
    expect(totals.revenue).toBe(1000);
    expect(totals.priced).toBe(2);
    expect(totals.average).toBe(500);
    expect(totals.count).toBe(3);
  });

  it("names the orders it kept out and what they carried, instead of dropping them quietly", () => {
    const totals = salesTotals([
      { status: "delivered", total: 600 },
      { status: "cancelled", total: 5000 },
      { status: "returned", total: 700 },
    ]);
    expect(totals.lostOrders).toBe(2);
    expect(totals.lostValue).toBe(5700);
  });

  it("treats an order with no total as unknown, never as zero", () => {
    const totals = salesTotals([
      { status: "delivered", total: 600 },
      { status: "new", total: null },
    ]);
    expect(totals.revenue).toBe(600);
    expect(totals.priced).toBe(1);
    expect(totals.average).toBe(600);
    expect(totals.count).toBe(2);
  });

  it("says the average is unknown when nothing carries a price", () => {
    const totals = salesTotals([{ status: "new", total: null }, { status: "cancelled", total: 900 }]);
    expect(totals.average).toBeNull();
    // «مفيش أوردر متسعّر» مش «صفر جنيه»: الكارت كان بيطبع 0 ج.م على فترة مفيهاش فلوس مقيسة.
    expect(totals.revenue).toBeNull();
  });

  it("counts every order a landing brought but only the live money behind it", () => {
    const totals = salesTotals([
      { status: "delivered", total: 600, landing_id: "L1" },
      { status: "cancelled", total: 900, landing_id: "L1" },
      { status: "delivered", total: 300, landing_id: null },
    ]);
    expect(totals.byLanding.get("L1")).toEqual({ count: 2, revenue: 600 });
    expect(totals.noLanding).toEqual({ count: 1, revenue: 300 });
  });
});

describe("the dashboard reads this and nothing of its own", () => {
  const page = readFileSync(join(process.cwd(), "app/dashboard/page.tsx"), "utf8");

  it("takes the sales numbers from lib/dashboard/sales", () => {
    expect(page).toMatch(/salesTotals/);
    expect(page).toMatch(/stats\.sales\.average/);
  });

  it("no longer divides a revenue sum by a count on the screen", () => {
    // The exact shape of the bug: `money(stats.revenue / stats.withTotal)`.
    expect(page).not.toMatch(/stats\.revenue\s*\/\s*stats\.withTotal/);
    expect(page).not.toMatch(/withTotal/);
  });
});
