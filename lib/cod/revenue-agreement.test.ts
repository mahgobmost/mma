// The same orders, the same number — on every screen that prints the same word.
//
// The audit's finding was not one wrong sum. It was ten orders reading 5,000 on the dashboard, 3,500 in
// the sales report and 2,000 on the COD screen, with all three called «إيراد». Each screen had its own
// arithmetic and its own idea of which statuses count, so a merchant could not trust any of the three —
// not even the one that happened to be right.
//
// Two facts exist here, and they are different facts: what the live orders are worth, and what was
// actually collected. Each is computed once in `lib/cod/revenue.ts`. This test drives the same orders
// through every screen's own entry point and fails if two of them disagree about the same word.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { averageOrder, collectedRevenue, netCollected, placedRevenue, splitMoney, type RevenueOrder } from "./revenue";
import { codReport, type CodUnitNumbers } from "./engine";
import { salesTotals } from "../dashboard/sales";
import { storeReport } from "../bi/store";

/** Ten orders: four delivered, two on the road, one new, three cancelled — one delivered row with no total. */
const ORDERS: Array<RevenueOrder & { id: string; phone: string; created_at: string }> = [
  { id: "o1", status: "delivered", total: 700, phone: "01000000001", created_at: "2026-12-20T10:00:00Z", collected: 650, payment_status: "paid" },
  { id: "o2", status: "delivered", total: 700, phone: "01000000001", created_at: "2026-12-21T10:00:00Z", payment_status: "paid" },
  { id: "o3", status: "delivered", total: 600, phone: "01000000002", created_at: "2026-12-22T10:00:00Z", payment_status: "paid" },
  { id: "o4", status: "delivered", total: null, phone: "01000000003", created_at: "2026-12-22T11:00:00Z" },
  { id: "o5", status: "shipped", total: 500, phone: "01000000004", created_at: "2026-12-23T10:00:00Z" },
  { id: "o6", status: "shipped", total: 500, phone: "01000000005", created_at: "2026-12-23T11:00:00Z" },
  { id: "o7", status: "new", total: 400, phone: "01000000006", created_at: "2026-12-24T10:00:00Z" },
  { id: "o8", status: "cancelled", total: 500, phone: "01000000007", created_at: "2026-12-24T11:00:00Z" },
  { id: "o9", status: "cancelled", total: 500, phone: "01000000008", created_at: "2026-12-24T12:00:00Z" },
  { id: "o10", status: "cancelled", total: 500, phone: "01000000009", created_at: "2026-12-24T13:00:00Z" },
];

const numbers: CodUnitNumbers = { price: 700, cost: 200, shipping: 60, return_cost: 40 };
const NOW = new Date("2026-12-31T09:00:00Z");

describe("«الإيراد» is one number on every screen", () => {
  it("the dashboard's sales card, the shop card and the definition agree", () => {
    const dashboard = salesTotals(ORDERS.map((order) => ({ status: order.status, total: order.total, landing_id: null })));
    const shop = storeReport(ORDERS.map((order) => ({ id: order.id, phone: order.phone, status: order.status, total: order.total, created_at: order.created_at })), NOW);
    // 700 + 700 + 600 + 500 + 500 + 400 = 3,400: the delivered row with no total adds nothing, the
    // three cancelled orders are not money, and nothing here is a second sum.
    expect(placedRevenue(ORDERS).value).toBe(3400);
    expect(dashboard.revenue).toBe(3400);
    expect(shop.revenue).toBe(3400);
  });

  it("the average is the same average everywhere, over the orders that carry a value", () => {
    const dashboard = salesTotals(ORDERS.map((order) => ({ status: order.status, total: order.total, landing_id: null })));
    const shop = storeReport(ORDERS.map((order) => ({ id: order.id, phone: order.phone, status: order.status, total: order.total, created_at: order.created_at })), NOW);
    // Six live orders carry a value, and 3,400 / 6 = 566.67 — money to the piastre, like every other
    // sum on these screens. The whole pound it used to round to was the same loss, one division later.
    expect(averageOrder(ORDERS).value).toBe(566.67);
    expect(dashboard.average).toBe(566.67);
    expect(shop.aov).toBe(566.67);
  });

  it("«اتحصّل» is the same number on the COD screen, the reconciliation and the definition", () => {
    const cod = codReport({ orders: ORDERS.map((order) => ({ ...order, governorate: "القاهرة" })), numbers, refunds: [] });
    const boxes = splitMoney(ORDERS.map((order) => ({ status: order.status, total: order.total, collected: order.collected ?? null, payment_status: order.payment_status ?? null, shipping: null })));
    // 650 recorded + 700 + 600; the delivered row with no total is unknown and adds nothing.
    expect(collectedRevenue(ORDERS).value).toBe(1950);
    expect(netCollected(ORDERS, []).collected).toBe(1950);
    expect(boxes.collected.amount).toBe(1950);
    // `deliveredRevenue` في محرّك الـCOD هو **قيمة** الأوردرات المتسلّمة (700 + 700 + 600)، مش الكاش
    // اللي دخل (650 + 700 + 600). الرقمين مختلفين عن قصد، وكل واحد فيهم بيتحسب مرة واحدة هنا.
    expect(cod.money.deliveredRevenue).toBe(2000);
  });

  it("a paid flag on an order that never arrived is cash in hand, and it is named apart", () => {
    // القاعدة اللي بُنيت عليها الشاشات: «متحصّل» = `payment_status='paid'`، مش حالة الشحنة. أوردر
    // اتدفع قبل ما يخرج فلوسه في الدرج فعلًا — بيتحسب متحصّل، وبيتسمّى كمان في خانه لوحده عشان
    // التاجر يشوف إن فيه أوردر اتدفع وعمره ماخرجش.
    const paidNew = [{ status: "new", total: 900, collected: null, payment_status: "paid" }];
    const boxes = splitMoney(paidNew);
    expect(boxes.collected.amount).toBe(900);
    expect(boxes.paidNotDelivered).toEqual({ count: 1, amount: 900 });
  });

  it("the three cancelled orders are named, not silently dropped", () => {
    const boxes = splitMoney(ORDERS.map((order) => ({ status: order.status, total: order.total, collected: order.collected ?? null, payment_status: order.payment_status ?? null, shipping: null })));
    const dashboard = salesTotals(ORDERS.map((order) => ({ status: order.status, total: order.total, landing_id: null })));
    expect(dashboard.lostOrders).toBe(3);
    expect(dashboard.lostValue).toBe(1500);
    expect(boxes.lost.amount).toBe(1500);
  });
});

describe("no screen keeps its own sum", () => {
  const source = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
  const OWN_SUM = /reduce\(\(sum, order\) => sum \+ \(order\.total \?\? 0\)/;

  const READERS: Array<[string, RegExp]> = [
    ["app/api/reports/sales/route.ts", /placedRevenue\(/],
    ["lib/bi/store.ts", /placedRevenue\(/],
    ["lib/dashboard/sales.ts", /placedRevenue\(/],
    ["app/api/reports/reconciliation/route.ts", /splitMoney\(/],
    ["lib/cod/engine.ts", /netCollected\(/],
  ];

  for (const [path, uses] of READERS) {
    it(`${path} asks lib/cod/revenue`, () => {
      const text = source(path);
      expect(text).toMatch(uses);
      expect(text, `${path} sums order totals on its own`).not.toMatch(OWN_SUM);
    });
  }
});
