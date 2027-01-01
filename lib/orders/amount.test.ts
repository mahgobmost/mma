// The order total is its parts, not the goods alone.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { orderAmount, orderFee, orderParts, recordedFee } from "./amount";

describe("recordedFee", () => {
  it("reads back the fee that was charged", () => {
    // 1 × 1,000 + 50 delivery + 10 fee − 100 discount = 960
    expect(recordedFee({ total: 960, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 100 })).toBe(10);
  });

  it("is zero when the row was built without one — a proven zero, not a guess", () => {
    expect(recordedFee({ total: 950, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 100 })).toBe(0);
  });

  // The row's parts and its total disagree: the fee is unknown, and reading it as zero is how a
  // quantity edit silently dropped the courier's fee.
  it("is unknown — not zero — when the parts are missing", () => {
    expect(recordedFee({ total: 950, wasQuantity: null, wasUnitPrice: 1000, shipping: 50, discount: 0 })).toBeNull();
    expect(recordedFee({ total: null, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 0 })).toBeNull();
  });

  it("is unknown — not zero — when the parts do not add up to the total", () => {
    expect(recordedFee({ total: 100, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 0 })).toBeNull();
    expect(recordedFee({ total: 500000, wasQuantity: 1, wasUnitPrice: 1000, shipping: 50, discount: 0 })).toBeNull();
  });
});

describe("orderAmount", () => {
  it("keeps the discount when the quantity changes", () => {
    // The case that was wrong: 1,000 + 50 − 100 = 950, and two pieces is 1,950 — not 2,050.
    expect(orderAmount({ unitPrice: 1000, quantity: 1, shipping: 50, discount: 100, fee: 0 })).toBe(950);
    expect(orderAmount({ unitPrice: 1000, quantity: 2, shipping: 50, discount: 100, fee: 0 })).toBe(1950);
  });

  it("keeps the fee that was charged", () => {
    expect(orderAmount({ unitPrice: 1000, quantity: 2, shipping: 50, discount: 100, fee: 10 })).toBe(1960);
  });

  it("بيقف لما الشحن مش مسجّل — الغائب مش صفر", () => {
    // الشحن الغائب كان بيتحسب صفر فالإجمالي ينقص، أو الخصم الغائب يتشال فالإجمالي يزيد. الاتنين بيغيّروا
    // المبلغ اللي دفعه العميل، فالدالة بترجّع `null` واللي بيكتب بيقول للمستخدم إن الرقم مش مقاس.
    expect(orderAmount({ unitPrice: 1000, quantity: 1, shipping: null, discount: 0, fee: 0 })).toBeNull();
    expect(orderAmount({ unitPrice: 1000, quantity: 1, shipping: 50, discount: null, fee: 0 })).toBeNull();
  });
});

describe("orderFee", () => {
  it("reads the fee the customer was charged off the order row", () => {
    // 2 × 1,000 + 50 delivery + 10 fee − 100 discount = 1,960
    expect(orderFee({ total: 1960, quantity: 2, unit_price: 1000, shipping: 50, discount: 100 })).toBe(10);
  });

  it("is zero for an order with no fee", () => {
    expect(orderFee({ total: 1950, quantity: 2, unit_price: 1000, shipping: 50, discount: 100 })).toBe(0);
  });

  it("is unknown when the row does not carry the parts", () => {
    expect(orderFee({ total: 1950, quantity: null, unit_price: null, shipping: 50, discount: null })).toBeNull();
  });

  it("is unknown when the recorded total was not built from the recorded parts", () => {
    expect(orderFee({ total: 100, quantity: 1, unit_price: 1000, shipping: 50, discount: 0 })).toBeNull();
  });
});

// The route that edits an amount used to rewrite the order's sentence from the single-product columns,
// which for a cart order replaced a two-product line with one product's — the other line's record gone.
describe("editing an amount leaves the order's own lines alone", () => {
  const route = readFileSync(join(process.cwd(), "app/api/orders/amount/route.ts"), "utf8");

  it("بيقرا السطور قبل ما يكتب النص، والكمية بتتكتب في السطر كمان", () => {
    // سطر واحد: الكمية تتكتب في السطر والنص يتولّد من الأرقام — من غير كده النص بيفضل «× 1»
    // والصف يقول ×2 في نفس الوقت.
    expect(route).toContain("landing_order_items");
    // والكمية اللي **ماتغيرتش** مابتتكتبش: تعديل العنوان كان بيكتب السطر من غير سبب، فأي مشكلة على
    // جدول السطور كانت بتوقع حفظ العنوان كمان برسالة عن الكمية.
    expect(route).toMatch(/if \(hasLines && lines\.length === 1 && !sameQuantity\)/);
    expect(route).toContain("update({ qty: quantity })");
    // أكتر من سطر: رفض برسالة، مش كتابة رقم مايطابقش السطور.
    expect(route).toContain("amount_has_lines");
  });

  it("says in the trail that the lines were left as they were", () => {
    expect(route).toContain("بنود الأوردر زي ما هي");
  });
});

describe("orderParts", () => {
  it("adds up when every part is recorded", () => {
    // 2 × 500 goods + 50 delivery + 30 fee − 100 discount = 980
    const parts = orderParts({ total: 980, quantity: 2, unit_price: 500, shipping: 50, discount: 100 });
    expect(parts.goods).toBe(1000);
    expect(parts.fee).toBe(30);
    expect(parts.addsUp).toBe(true);
    expect(Math.round(((parts.goods ?? 0) + (parts.shipping ?? 0) - (parts.discount ?? 0) + (parts.fee ?? 0)) * 100) / 100).toBe(980);
  });

  it("says the goods are unknown on a multi-line order instead of printing total − shipping", () => {
    // No single unit price: the goods cannot be read from the row, and `total − shipping` already had
    // the discount inside it — the screen then subtracted the discount a second time.
    const parts = orderParts({ total: 1040, quantity: 3, unit_price: null, shipping: 50, discount: 100 });
    expect(parts.goods).toBeNull();
    expect(parts.addsUp).toBe(false);
  });

  it("refuses to call a column that does not reconcile «مكوّنة»", () => {
    // The total is below its own parts, so there is no fee that explains the difference: the fee is
    // unknown (not zero) and the column is not said to add up.
    const parts = orderParts({ total: 900, quantity: 2, unit_price: 500, shipping: 50, discount: 0 });
    expect(parts.goods).toBe(1000);
    expect(parts.fee).toBeNull();
    expect(parts.addsUp).toBe(false);
  });
});

// The desk's form arrives filled with the order's own quantity and price, so fixing a phone number sent the
// same two numbers back and the guard refused the whole form over money nobody touched.
describe("تعديل بيانات العميل مش تعديل مبلغ", () => {
  const route = readFileSync(join(process.cwd(), "app/api/orders/amount/route.ts"), "utf8");
  const page = readFileSync(join(process.cwd(), "app/orders/[id]/edit/page.tsx"), "utf8");

  it("نفس الكمية ونفس السعر = مفيش تغيير، ومفيش كتابة", () => {
    expect(route).toContain("if (sameQuantity && samePrice)");
    expect(route).toContain("unchanged: true");
  });

  it("الرسالة بتقول سببها: مرتجع ولا تحصيل", () => {
    expect(route).toContain('payment === "refunded" || payment === "refund_pending"');
    expect(route).toContain('"refunded_order"');
    // ومفيش «اتحصّل منه مبلغ مسجّل» على أوردر محصّله null.
    expect(route).not.toContain("اتحصّل منه مبلغ مسجّل");
  });

  it("الشاشة مابتبعتش المبلغ غير لما يتغير فعلًا", () => {
    expect(page).toContain("const moneyMoved =");
    expect(page).toContain("if (moneyMoved &&");
  });
});

// الخصم الغائب كان بيتحول صفر في `orderParts`، والنتيجة إن الشاشة كانت تطبع «مفيش خصم» على أوردر فيه
// خصم، و`orderFee` كانت تقرا الخصم كأنه رسوم تحصيل — رسوم مش موجودة، بالفرق بين الاتنين.
describe("الخصم الغائب مش صفر", () => {
  it("أجزاء الأوردر بتسيب الخصم مجهول ومش بتخترع رسوم", () => {
    // 1,000 سلعة + 50 شحن، والإجمالي المسجّل 950 (فيه خصم 100 مش مسجّل في عموده).
    const parts = orderParts({ total: 950, quantity: 1, unit_price: 1000, shipping: 50, discount: null });
    expect(parts.discount).toBeNull();
    // الصفر كان بيطلع رسوم = 950 − (1000 + 50 − 0) = −100، يعني «الشحن رخيص 100».
    expect(parts.fee).toBeNull();
    expect(parts.addsUp).toBe(false);
  });

  it("والخصم المسجّل بيفضل بيعدّي", () => {
    const parts = orderParts({ total: 950, quantity: 1, unit_price: 1000, shipping: 50, discount: 100 });
    expect(parts.discount).toBe(100);
    expect(parts.fee).toBe(0);
    expect(parts.addsUp).toBe(true);
  });

  it("و`orderFee` مابتحسبش رسوم على خصم مجهول", () => {
    expect(orderFee({ total: 950, quantity: 1, unit_price: 1000, shipping: 50, discount: null })).toBeNull();
  });
});
