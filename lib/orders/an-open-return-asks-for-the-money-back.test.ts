// مرتجع مفتوح بمبلغ = فلوس مستحقة الرجوع، مش أوردر «مدفوع».
//
// العطل المقيس: الأوردر #2 عليه مرتجع `received` بمبلغ 260 (اتوافق عليه ووصل المخزن)، والكارت فضل
// «تم الدفع» ومفيش `refund_pending`. الحالة كانت بتتغيّر على مستوى الأوردر بس، فحركة المرتجع نفسه
// مكانتش بتوصل للفلوس.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openReturnAsksForMoney, paymentFromReturns } from "./return-money";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("مرتجع مفتوح بمبلغ بيسأل عن فلوسه", () => {
  it("approved أو received بمبلغ أكبر من صفر = مطلوب رد", () => {
    expect(openReturnAsksForMoney("received", 260)).toBe(true);
    expect(openReturnAsksForMoney("approved", 260)).toBe(true);
    expect(openReturnAsksForMoney("received", "260.00")).toBe(true);
  });

  it("طلب لسه · مردود خلاص · مبلغ صفر أو غايب = مش مطلوب", () => {
    expect(openReturnAsksForMoney("requested", 260)).toBe(false);
    expect(openReturnAsksForMoney("refunded", 260)).toBe(false);
    expect(openReturnAsksForMoney("received", 0)).toBe(false);
    expect(openReturnAsksForMoney("received", null)).toBe(false);
    expect(openReturnAsksForMoney("received", "")).toBe(false);
    expect(openReturnAsksForMoney("received", "مش رقم")).toBe(false);
  });
});

describe("الحالة المالية للأوردر محسوبة من مرتجعاته", () => {
  it("مدفوع + مرتجع مفتوح بمبلغ = في انتظار الاسترداد", () => {
    expect(paymentFromReturns({ status: "delivered", payment: "paid", returns: [{ status: "received", amount: 260 }] })).toBe("refund_pending");
  });

  it("آخر مرتجع مفتوح اتقفل = رجوع لمدفوع", () => {
    expect(paymentFromReturns({ status: "delivered", payment: "refund_pending", returns: [{ status: "refunded", amount: 260 }] })).toBe("paid");
    expect(paymentFromReturns({ status: "delivered", payment: "refund_pending", returns: [] })).toBe("paid");
  });

  it("الأوردر نفسه في حالة إرجاع = مفيش تغيير، `paymentAfterReturn` هي اللي بتحكم", () => {
    expect(paymentFromReturns({ status: "returned", payment: "refund_pending", returns: [] })).toBeNull();
  });

  it("المردود بالكامل (refunded) ومحصلش (unpaid) مش من شغل السطر ده", () => {
    expect(paymentFromReturns({ status: "delivered", payment: "refunded", returns: [{ status: "received", amount: 260 }] })).toBeNull();
    expect(paymentFromReturns({ status: "delivered", payment: "unpaid", returns: [{ status: "received", amount: 260 }] })).toBeNull();
  });

  it("مرتجعين: واحد اتقفل وواحد لسه مفتوح = يفضل مستني", () => {
    expect(
      paymentFromReturns({
        status: "delivered",
        payment: "refund_pending",
        returns: [
          { status: "refunded", amount: 100 },
          { status: "approved", amount: 60 },
        ],
      }),
    ).toBeNull();
  });
});

describe("المسارات بتوصل القرار للفلوس", () => {
  it("راوت المرتجعات بيحسب الحالة المالية بعد كل حركة ويكتبها ويتحقق من الصف", () => {
    const route = read("app/api/returns/route.ts");
    expect(route).toContain('from "@/lib/orders/return-money"');
    expect(route).toContain("paymentFromReturns(");
    expect(route).toMatch(/update\(\{ payment_status: next \}\)/);
    expect(route).toMatch(/\.select\("id,payment_status"\)/);
  });

  it("رجوع المرتجع بيتشال معاه أثر الفلوس", () => {
    const route = read("app/api/orders/status/route.ts");
    expect(route).toContain("paymentFromReturns(");
  });

  it("صفحة الأوردر مابتقولش «لسه مش متحصّل» تحت مبلغ متسجل", () => {
    const page = read("app/orders/[id]/page.tsx");
    expect(page).not.toMatch(/متسجل: \$\{amountCell\(order\.cod_collected\)\}[\s\S]{0,1200}لسه مش متحصّل/);
    expect(page).toContain("التحصيل متسجل");
  });
});
