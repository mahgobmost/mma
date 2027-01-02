// التتبّع كان بيقول «اتسلّم» وخلاص. عميل اتردت له فلوسه كان بيقرا إن الشحنة وصلت ومش عارف حاجة عن فلوسه،
// والمرتجع أصلًا صف في `store_returns` مش قيمة في `payment_status` — فالحالة لازم تتقرا من الاتنين.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { customerMoneyLine } from "./parity";
import { customerStats } from "./customer-stats";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/store/track/route.ts"), "utf8");

describe("العميل بيسمع عن فلوسه", () => {
  it("مبلغ اترد بيقول المبلغ نفسه", () => {
    const line = customerMoneyLine({ status: "delivered", payment_status: "paid", total: 399, refunded: 399 });
    expect(line).toContain("اترد لك");
    expect(line).toContain("399");
  });

  it("اتسلّم والفلوس لسه في المحفظة بيقول كده", () => {
    expect(customerMoneyLine({ status: "delivered", payment_status: null, total: 399, refunded: 0 })).toBe(
      "الفلوس لسه ماتحصّلتش",
    );
  });

  it("الفلوس اتحصّلت بتتقال كواقع عن الكاش مش عن الشحنة", () => {
    expect(customerMoneyLine({ status: "delivered", payment_status: "paid", total: 399, refunded: 0 })).toBe(
      "مستلم — الفلوس اتحصّلت",
    );
  });

  it("أوردر لسه في الطريق مابيقولش حاجة عن الفلوس", () => {
    expect(customerMoneyLine({ status: "new", payment_status: null, total: 399, refunded: 0 })).toBe("");
  });

  it("الراوت بيحسب الجملة من دالة واحدة وبيحطها في السطر اللي العميل بيقراه", () => {
    expect(route).toContain("customerMoneyLine(");
    expect(route).toContain("و${money}");
    expect(route).toContain("money,");
  });
});

describe("العميل اللي اتردت فلوسه مش «مفتوح»", () => {
  it("أوردر حالته refunded وليه مرتجع = «اتلغت أو ارتجعت» زاد", () => {
    // اللي اتقاس على الحي: عميل أوردراته الاتنين «مردود للعميل» واترد له ٧٩٨، والكارت قال
    // «اتلغت أو ارتجعت ٠» و«الصافي ٧٩٨».
    const orders = [
      { id: "o1", status: "refunded", total: 399, collected: 399 },
      { id: "o2", status: "refunded", total: 399, collected: 399 },
    ];
    const refunds = [
      { order_id: "o1", amount: 399 },
      { order_id: "o2", amount: 399 },
    ];
    const stats = customerStats(orders, refunds);
    expect(stats.lost).toBe(2);
    expect(stats.open).toBe(0);
    // الأوردرين دول `refunded` من غير `payment_status`، فالمحصّل **مش معروف** مش صفر: صفر كان بيقول
    // «العميل مدفعش» عن عميل دفع واترد له. الكارت بيطبع «—»، و`collectedUnknown` بتقول ليه.
    expect(stats.collected).toBeNull();
    expect(stats.collectedUnknown).toBe(true);
    expect(stats.refunded).toBe(798);
  });

  it("والحالة الملغية لوحدها لسه بتحسب «راح»", () => {
    const stats = customerStats([{ id: "o3", status: "cancelled", total: 100, collected: null }], []);
    expect(stats.lost).toBe(1);
  });
});
