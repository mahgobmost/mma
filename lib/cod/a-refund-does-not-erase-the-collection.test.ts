// الحارس: رد المبلغ مايمسحش إن الفلوس دخلت.
//
// اتقاس على الحي (أوردر 9468b1f0 · مرتجع fcc3d0d6): تحصيل 390 → استرداد 390 → تقرير المبيعات قال
// «الفلوس اللي دخلت: —» و«الصافي: مفيش». السبب: `paidRevenue` كانت بتعدّ `paid` بس، وp50 بتحوّل الحالة
// لـ`refund_pending` بعد الاسترداد، فالأوردر خرج من المحصّل. الصح: محصّل 390 · مردود 390 · صافي 0.
import { describe, expect, it } from "vitest";
import { collectedRevenue, isCollected, netOfRefunds, paidRevenue } from "@/lib/cod/revenue";

const refunded = { status: "returned", payment_status: "refund_pending", total: 390, cod_collected: 390 };
const paid = { status: "delivered", payment_status: "paid", total: 390, cod_collected: 390 };
const unpaid = { status: "delivered", payment_status: "unpaid", total: 390, cod_collected: null };

describe("الاسترداد مايمسحش التحصيل", () => {
  it("refund_pending وrefunded محسوبين إنهم محصّلين", () => {
    expect(isCollected(refunded)).toBe(true);
    expect(isCollected({ ...refunded, payment_status: "refunded" })).toBe(true);
    expect(isCollected(paid)).toBe(true);
    expect(isCollected(unpaid)).toBe(false);
  });

  it("المحصّل بيفضل 390 بعد الاسترداد، والصافي صفر", () => {
    const collected = collectedRevenue([refunded]);
    expect(collected.value).toBe(390);
    expect(netOfRefunds(collected.value, 390)).toBe(0);
  });

  it("paidRevenue مابتفقدش الأوردر المردود", () => {
    expect(paidRevenue([refunded]).orders).toBe(1);
    expect(paidRevenue([refunded]).value).toBe(390);
  });

  it("مفيش محصّل خالص = null، مش صفر", () => {
    expect(collectedRevenue([unpaid]).value).toBeNull();
    expect(netOfRefunds(null, 390)).toBeNull();
  });
});
