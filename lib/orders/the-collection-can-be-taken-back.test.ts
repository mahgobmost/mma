// «سجّل التحصيل» كان بيكتب المبلغ وبس — والعلم بيتحسب من المبلغ، فمفيش طريق للرجوع: أوردر اتسجل
// تحصيله بالغلط كان بيفضل «متحصّل» للأبد، والرقم اللي التاجر بيبني عليه قراره غلط ومفيش إصلاح.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/orders/status/route.ts"), "utf8");
const page = readFileSync(join(process.cwd(), "app/orders/[id]/page.tsx"), "utf8");

describe("التحصيل بيتسجل ويترجع", () => {
  it("التسجيل بيكتب التلاتة مع بعض: المبلغ والعلم والتاريخ", () => {
    expect(route).toContain("patch.cod_collected = collected.amount");
    expect(route).toContain("paymentAfterCollection(collected.amount");
    expect(route).toContain("if (paymentBecamePaid) patch.paid_at = new Date().toISOString();");
  });

  it("والرجوع بيمسح التلاتة، مش واحد منهم", () => {
    expect(route).toContain("if (askedClear)");
    expect(route).toContain("patch.cod_collected = null;");
    expect(route).toContain('patch.payment_status = "unpaid";');
    expect(route).toContain("patch.paid_at = null;");
  });

  it("وقبل ما العمود يوصل، النداء بيكمّل من غيره بدل ما يقع", () => {
    expect(route).toMatch(/paid_at[\s\S]{0,400}writeRow\(withoutStamp\)/);
  });

  it("والشاشة فيها الزرار والمسار العكسي", () => {
    expect(page).toContain("سجّل التحصيل");
    expect(page).toContain("التحصيل اتسجل بالغلط — ارجعه");
    expect(page).toContain("clearCollected: true");
    expect(page).toContain("paid_at");
  });
});
