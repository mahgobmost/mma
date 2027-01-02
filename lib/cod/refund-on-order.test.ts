// A returned order is not cash in the drawer, on the order's own page either.
//
// The live defect: order #2 for 2,955 was fully returned and the refund of 2,955 was written on the
// return row — and the order page still read «المبلغ المحصّل: متسجل 2,955», with no refund line at all.
// Every report that took the order's money from that row was wrong by the refund, and the merchant was
// reading cash the customer already had back.
//
// `lib/cod/revenue.ts` answers the question with three parts (collected, refunded, net). This pins the
// arithmetic, and reads the two screens that have to ask it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { netCollected } from "./revenue";

const source = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("the money of a returned order", () => {
  it("nets a full refund to zero instead of leaving the gross on the screen", () => {
    const money = netCollected([{ status: "delivered", total: 2955, collected: 2955, payment_status: "paid" }], [{ amount: 2955 }]);
    expect(money.collected).toBe(2955);
    expect(money.refunded).toBe(2955);
    expect(money.net).toBe(0);
  });

  it("keeps a partial refund as a subtraction, not a new total", () => {
    const money = netCollected([{ status: "delivered", total: 1000, collected: 1000, payment_status: "paid" }], [{ amount: 400 }]);
    expect(money.net).toBe(600);
  });

  it("counts a refund row with no amount as unmeasured instead of zero", () => {
    const money = netCollected([{ status: "delivered", total: 1000, collected: 1000, payment_status: "paid" }], [{ amount: null }]);
    expect(money.net).toBe(1000);
    expect(money.unmeasured).toBe(1);
  });
});

describe("the order page asks the refund question", () => {
  const page = source("app/orders/[id]/page.tsx");

  it("reads the order's refunds", () => {
    expect(page).toMatch(/from\("store_returns"\)/);
    // كل مرتجعات الأوردر بتتقرا، والتفريق في الكود: `refunded` بيتخصم، والباقي «مستني رد مبلغ».
    expect(page).toMatch(/pendingRefundForOrder\(/);
    expect(page).toMatch(/refundedSum\(/);
    expect(page).toMatch(/netOfRefunds\(/);
  });

  it("prints the refund and the net, not only what came in", () => {
    expect(page).toMatch(/مردود للعميل/);
    expect(page).toMatch(/الصافي اللي فضل/);
  });

  it("does not prefill the collected box with the order's own total", () => {
    // A placeholder equal to the value looks like a filled field, and «احفظ» on the empty field
    // answered «لازم يكون رقم» while the box looked full.
    expect(page).not.toMatch(/placeholder=\{order\.total === null \? "" : String\(Math\.round\(order\.total\)\)\}/);
    expect(page).toMatch(/placeholder="مثال: 250"/);
  });
});

describe("the sales report prints the net", () => {
  const route = source("app/api/reports/sales/route.ts");
  const page = source("app/reports/sales/page.tsx");

  it("reads the window's refunds and subtracts them", () => {
    // قراية المردودات بقت في `lib/reports/sales-refunds.ts` (التقرير والملف بيقروا منها الاتنين)،
    // والحارس بيسأل المكانين: القراية موجودة، والراوت بينادي عليها.
    expect(readFileSync(join(process.cwd(), "lib/reports/sales-refunds.ts"), "utf8")).toMatch(/from\("store_returns"\)/);
    expect(route).toMatch(/loadSalesRefunds\(/);
    expect(route).toMatch(/refundedSum\(/);
    expect(route).toMatch(/netOfRefunds\(/);
  });

  it("shows the net with the two parts it came from", () => {
    expect(page).toMatch(/totals\.netCollected/);
    expect(page).toMatch(/اتحصّل \$\{money\(totals\.deliveredRevenue\)\} − مردود/);
  });
});
