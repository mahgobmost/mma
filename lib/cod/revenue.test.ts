import { describe, expect, it } from "vitest";
import { collectedAmountOf, collectedRevenue, isCollectedStatus, isLostStatus, moneyWhereOf, netCollected, netOfRefunds, placedRevenue, refundedSum, splitMoney, refundsOfOrders } from "./revenue";

const orders = [
  { status: "new", total: 1000 },
  { status: "confirmed", total: 1000 },
  // «متحصّل» بيتحدد بالدفع: الأوردر المتسلّم اللي من غير `payment_status='paid'` فلوسه لسه مع المندوب.
  { status: "delivered", total: 1000, payment_status: "paid" },
  { status: "delivered", total: 1000, payment_status: "paid" },
  { status: "returned", total: 1000 },
  { status: "cancelled", total: 1000 },
];

describe("two revenues, two sums", () => {
  it("counts what was placed, without the orders that came back or were cancelled", () => {
    const placed = placedRevenue(orders);
    expect(placed.value).toBe(4000);
    expect(placed.orders).toBe(4);
    expect(placed.count).toBe(4);
  });

  it("counts only what was collected", () => {
    const collected = collectedRevenue(orders);
    expect(collected.value).toBe(2000);
    expect(collected.orders).toBe(2);
  });

  it("refuses a sum when no order carries a value", () => {
    const empty = orders.map((order) => ({ ...order, total: null }));
    expect(placedRevenue(empty).value).toBeNull();
    expect(collectedRevenue(empty).value).toBeNull();
  });

  it("treats a parcel that came back from shipping as lost, not as placed value", () => {
    expect(isLostStatus("shipment_returned")).toBe(true);
    expect(isLostStatus("Delivered")).toBe(false);
    const withReturnedShipment = [...orders, { status: "shipment_returned", total: 500 }];
    expect(placedRevenue(withReturnedShipment).value).toBe(4000);
  });
});

// The bug this guards: three screens each kept their own list of statuses, and none of the lists
// carried «ملغى» (alef maqsura) or `canceled` (one l). A row written either way was a sale on every
// screen at once — a cancelled order counted as revenue, and nobody could see it in the total.
describe("one definition of «ملغي», whatever spelling the row used", () => {
  it("knows the spellings the rows actually carry", () => {
    for (const spelling of ["cancelled", "canceled", "ملغي", "ملغى", "Cancelled", " cancelled "]) {
      expect(isLostStatus(spelling), spelling).toBe(true);
      expect(moneyWhereOf(spelling), spelling).toBe("lost");
    }
  });

  it("counts a return and a refusal as lost, not as a sale", () => {
    for (const spelling of ["returned", "shipment_returned", "refused", "مرتجع", "مرفوض"]) {
      expect(isLostStatus(spelling), spelling).toBe(true);
    }
  });

  it("drops «ملغى» out of the placed revenue instead of adding it", () => {
    const placed = placedRevenue([
      { status: "new", total: 500 },
      { status: "ملغى", total: 900 },
      { status: "canceled", total: 900 },
    ]);
    expect(placed.value).toBe(500);
    expect(placed.orders).toBe(1);
  });
});

describe("where the money is", () => {
  it("calls a delivered parcel collected and nothing else", () => {
    expect(moneyWhereOf("delivered")).toBe("collected");
    expect(moneyWhereOf("مسلّم")).toBe("collected");
    for (const other of ["new", "confirmed", "preparing", "awaiting_shipment", "shipped", "return_requested", "returning"]) {
      expect(moneyWhereOf(other), other).toBe("on_the_road");
    }
  });

  it("names a paid order that has not shipped, and still counts its cash", () => {
    // The reconciliation screen used to read `payment_status = paid` as money in the drawer, so an
    // order that was still `new` sat in «اتحصّل» and the screen reconciled itself against a number
    // that had never arrived.
    const split = splitMoney([
      { status: "new", total: 700, payment_status: "paid" },
      { status: "delivered", total: 300, payment_status: "paid" },
    ]);
    // الاتنين فلوسهم دخلت (مدفوع)، وواحد منهم لسه ماخرجش — وده اللي بيتسمّى.
    expect(split.collected.count).toBe(2);
    expect(split.collected.amount).toBe(1000);
    expect(split.onTheRoad.amount).toBe(0);
    expect(split.paidNotDelivered).toEqual({ count: 1, amount: 700 });
  });

  it("puts every order in exactly one box, so the boxes add up to the orders", () => {
    const split = splitMoney([
      { status: "new", total: 100 },
      { status: "ملغى", total: 200 },
      { status: "delivered", total: 300, payment_status: "paid" },
      { status: "returning", total: 400 },
    ]);
    expect(split.collected.amount).toBe(300);
    expect(split.onTheRoad.amount).toBe(500);
    expect(split.lost.amount).toBe(200);
    expect(split.collected.count + split.onTheRoad.count + split.lost.count).toBe(4);
    expect(split.unknownStates).toEqual([]);
  });

  it("keeps a state it has never seen in the road box and names it", () => {
    const split = splitMoney([{ status: "حالة-من-نسخة-تانية", total: 50 }]);
    expect(split.onTheRoad.amount).toBe(50);
    expect(split.unknownStates).toEqual(["حالة-من-نسخة-تانية"]);
  });
});

describe("the cash that was actually handed over", () => {
  it("prefers the recorded collection over the order's own total", () => {
    expect(collectedAmountOf({ status: "delivered", total: 1000, collected: 950, payment_status: "paid" })).toBe(950);
    expect(collectedAmountOf({ status: "delivered", total: 1000, collected: null, payment_status: "paid" })).toBe(1000);
    expect(collectedAmountOf({ status: "delivered", total: null, collected: null, payment_status: "paid" })).toBeNull();
  });

  // العطل اللي الحارس ده اتكتب عشانه: صفحة عميل قالت «محصّل فعليًا 1,177» = 763 + 414 (إجمالي أوردرين
  // متسلّمين)، ومجموع `cod_collected` لنفس العميل صفر. الشحنة وصلت، الفلوس لسه مع المندوب.
  it("does not read a delivered order's invoice as cash before the collection is recorded", () => {
    expect(collectedAmountOf({ status: "delivered", total: 414, collected: 0 })).toBeNull();
    expect(collectedAmountOf({ status: "delivered", total: 414 })).toBeNull();
    expect(collectedRevenue([{ status: "delivered", total: 763 }, { status: "delivered", total: 414 }]).value).toBeNull();
    expect(collectedRevenue([{ status: "delivered", total: 763, payment_status: "paid", collected: 700 }]).value).toBe(700);
  });

  // A cancelled parcel brought nothing in. Reading its invoice as «collected» is how a 500 order that
  // never shipped came to have a 500 refund room.
  it("does not read a cancelled or undelivered order's invoice as cash", () => {
    for (const status of ["cancelled", "ملغى", "returned", "shipment_returned", "new", "shipped"]) {
      expect(collectedAmountOf({ status, total: 1000 }), status).toBeNull();
    }
  });

  it("still reads a recorded collection on an order that did not end delivered", () => {
    expect(collectedAmountOf({ status: "returned", total: 1000, collected: 400, payment_status: "paid" })).toBe(400);
  });

  it("adds up the recorded amounts, not the invoices", () => {
    const collected = collectedRevenue([
      { status: "delivered", total: 1000, collected: 900, payment_status: "paid" },
      { status: "delivered", total: 1000, payment_status: "paid" },
    ]);
    expect(collected.value).toBe(1900);
    expect(collected.count).toBe(2);
  });

  it("only collects a delivered order", () => {
    expect(isCollectedStatus("new")).toBe(false);
    expect(isCollectedStatus("مسلّم")).toBe(true);
  });
});

describe("refunds come off what was collected", () => {
  it("counts a refund with no amount as unmeasured, never as zero", () => {
    const refunds = refundedSum([{ amount: 150 }, { amount: null }, { amount: 50 }]);
    expect(refunds.value).toBe(200);
    expect(refunds.count).toBe(2);
    expect(refunds.unmeasured).toBe(1);
  });

  it("nets the refunds off the collected money", () => {
    expect(netOfRefunds(1000, 200)).toBe(800);
    expect(netOfRefunds(1000, 0)).toBe(1000);
    expect(netOfRefunds(null, 200)).toBeNull();
  });

  it("keeps piastres instead of rounding the net", () => {
    expect(netOfRefunds(1000.55, 0.3)).toBe(1000.25);
  });
});

// The refund leaves the shop and no screen subtracts it, so «اتحصّل» was a number that only grew.
describe("collected, refunded, and what stayed", () => {
  const delivered = [
    { status: "delivered", total: 600, payment_status: "paid" },
    { status: "delivered", total: 400, payment_status: "paid" },
    { status: "new", total: 900 },
  ];

  it("returns the three parts together", () => {
    const money = netCollected(delivered, [{ amount: 250 }]);
    expect(money).toEqual({ collected: 1000, refunded: 250, net: 750, unmeasured: 0 });
  });

  it("names a refund whose amount was never written", () => {
    const money = netCollected(delivered, [{ amount: null }]);
    expect(money.refunded).toBe(0);
    expect(money.net).toBe(1000);
    expect(money.unmeasured).toBe(1);
  });

  it("says nothing rather than zero when nothing was collected", () => {
    const money = netCollected([{ status: "new", total: 900 }], [{ amount: 50 }]);
    expect(money.collected).toBeNull();
    expect(money.net).toBeNull();
    expect(money.refunded).toBe(50);
  });
});

describe("المردودات بتتقرا بالأوردر مش بتاريخ الاسترداد", () => {
  it("صف مرتجع من غير refunded_at بيتحسب لو أوردره في الفترة", () => {
    // العطل: الفلترة بـ`refunded_at` بتشيل الصف، والشاشة تقول «مردود 0» والفلوس راجعة.
    const refunds = [{ order_id: "o1", amount: 414 }];
    expect(refundsOfOrders(refunds, ["o1", "o2"])).toEqual(refunds);
  });

  it("مردود على أوردر بره الفترة مايتحسبش", () => {
    expect(refundsOfOrders([{ order_id: "old", amount: 100 }], ["o1"])).toEqual([]);
  });
});
