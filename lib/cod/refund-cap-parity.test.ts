// سقف الرد: الكود والقاعدة لازم يقولوا نفس الكلام.
//
// العطل المقيس (P0): أوردر متسلّم ٣٤٠ و`cod_collected` فاضي. `lib/cod/return-caps.ts` كان بياخد السقف
// = إجمالي الأوردر (٣٤٠)، فالشاشة تسمح بالرد؛ و`guard_refund_cap` بعد `0327` بياخد السقف =
// `cod_collected` بس (صفر)، فبيرمي `refund_exceeds_cap`. النتيجة: المرتجع عالق مستحيل يتقفل، والرد
// العام «الحفظ مامشيش» من غير سبب.
//
// الاختبارات دي بتمنع التعريفين يفترقوا تاني، وبتمنع السبب يتخبّى.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { refundRoom } from "./return-caps";

const root = process.cwd();
const caps = readFileSync(join(root, "lib/cod/return-caps.ts"), "utf8");
const route = readFileSync(join(root, "app/api/returns/route.ts"), "utf8");
const page = readFileSync(join(root, "app/returns/page.tsx"), "utf8");
const sql = readFileSync(join(root, "supabase/migrations/0327_refunds_only_what_you_collected.sql"), "utf8");

describe("سقف الرد: تعريف واحد", () => {
  it("القاعدة بتاخد المحصّل بس", () => {
    expect(sql).toMatch(/v_cap := coalesce\(v_order\.cod_collected, 0\)/);
  });

  it("الكود بياخد المحصّل بس — مش الإجمالي", () => {
    // لو رجع `total` كسقف، الاختبار بيفشل: ده اللي عمل الـ400.
    expect(caps).not.toMatch(/isCollectedStatus/);
    expect(refundRoom({ total: 340, cod_collected: null, status: "delivered" }, 0).available).toBe(0);
    expect(refundRoom({ total: 340, cod_collected: 340, status: "delivered" }, 0).available).toBe(340);
  });

  it("رفض القاعدة بيقول السبب: detail + hint + رسالة عربية مفهومة", () => {
    expect(route).toMatch(/refund_exceeds_cap/);
    expect(route).toMatch(/raw\.hint/);
    expect(route).toMatch(/detail: text/);
    expect(route).toMatch(/hint \? \{ hint \}/);
  });

  it("رسالة الاستلام بتفرّق بين «رجعت» و«المنتج غير متتبَّع»", () => {
    expect(route).toMatch(/restockTracked/);
    expect(page).toMatch(/body\.restockTracked === false/);
    expect(page).toMatch(/رصيده مش متتبَّع/);
  });

  it("«جرّب تاني» بيبعت الطلب تاني مش بيقرا القايمة بس", () => {
    expect(page).toMatch(/lastAttempt/);
    expect(page).toMatch(/if \(lastAttempt\) void move\(lastAttempt\.row, lastAttempt\.refund\)/);
  });
});
