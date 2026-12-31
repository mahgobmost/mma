// «الشحن المحصّل» مجموع الأوردرات اللي عليها شحن مسجّل، مش كل الأوردرات.
//
// The server used to add `shipping ?? 0`, so an order with no shipping recorded contributed nothing and the
// total read as the whole of what was collected. The API now answers with how many orders the figure covers
// and how many it cannot; the card has to say it, because the number alone is the lie.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/reports/sales/page.tsx"), "utf8");

describe("الشحن المحصّل بيقول كام بيغطي", () => {
  it("الشاشة بتقرا العدّين من الرد", () => {
    expect(page).toContain("shippingOrders: number;");
    expect(page).toContain("shippingMissing: number;");
    expect(page).toContain("totals.shippingMissing");
    expect(page).toContain("totals.shippingOrders");
  });

  it("السطر بيظهر بس لما في أوردر من غير شحن، وبكلمة «مش كامل»", () => {
    expect(page).toContain("totals.shippingMissing > 0");
    expect(page).toContain("الرقم ده مش كامل");
    expect(page).toContain("من غير شحن مسجّل");
    // The note sits inside the shipping card: it is about that one figure, not the whole report.
    const card = page.slice(page.indexOf('title="الشحن المحصّل"'));
    expect(card.slice(0, 900)).toContain("data-shipping-coverage");
  });
});
