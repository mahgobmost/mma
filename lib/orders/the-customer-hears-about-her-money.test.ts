// التتبّع كان بيقول «اتسلّم» وخلاص. عميل اتردت له فلوسه كان بيقرا إن الشحنة وصلت ومش عارف حاجة عن فلوسه،
// والمرتجع أصلًا صف في `store_returns` مش قيمة في `payment_status` — فالحالة لازم تتقرا من الاتنين.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { customerMoneyLine } from "./parity";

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
