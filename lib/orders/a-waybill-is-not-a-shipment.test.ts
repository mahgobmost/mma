// رقم البوليصة مش شحنة.
//
// العطل المقيس: «حفظ البوليصة» كتب `courier`/`waybill_no` **وكمان** `status: new → shipped` و`ship_attempts:1`.
// الزرار اسمه حفظ، والشاشة قالت حفظ، والحالة اتغيّرت. اللي بيحصل لازم يكون مكتوب قبل الدوس، والنقل
// بيحصل لما الشاشة تطلبه بالاسم (`moveTo`). والمسح قرار صريح كمان: تفريغ الخانتين كان بيرجع
// «مفيش حاجة تتكتب» فالبوليصة الغلط مالهاش مخرج.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { confirmMessage } from "../../app/orders/[id]/page";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/orders/waybill/route.ts"), "utf8");
const ui = readFileSync(join(root, "components/order-shipping.tsx"), "utf8");

describe("البوليصة مابتشحنش لوحدها", () => {
  it("الحفظ مايغيّرش الحالة: النقل بييجي من `moveTo` بس", () => {
    expect(route).toContain("const nextStatus = clear ? \"\" : moveTo;");
    // الشكل القديم: وجود رقم بوليصة = شحن.
    expect(route).not.toMatch(/waybillNo \|\| current\.waybill_no \? "shipped"/);
  });

  it("وفيه مسح صريح بيسيب الحالة زي ما هي", () => {
    expect(route).toContain("const clear = body.clear === true;");
    expect(route).toContain("patch.waybill_no = null;");
    expect(route).toMatch(/if \(clear\) \{[\s\S]{0,200}patch\.courier = null;/);
    // المسح مش بيتحسب «مفيش حاجة تتكتب».
    expect(route).toMatch(/if \(!clear && !waybillNo && !courier && !note && !status\)/);
  });

  it("والشاشة بتقول اللي هيحصل قبل الدوس، وبعنوانين مختلفين", () => {
    expect(ui).toContain("حفظ وتحويل لقيد التوصيل");
    expect(ui).toContain("حالة الأوردر بتفضل زي ما هي");
    expect(ui).toContain("امسح البوليصة");
    // المسح بيتأكد قبل ما يمشي، ومابيغيّرش الحالة في الواجهة.
    expect(ui).toMatch(/<Confirm[\s\S]{0,300}امسح البوليصة\؟/);
    expect(ui).toContain('onSaved({ waybillNo: null, courier: null, status: "" })');
  });
});

describe("رسالة التأكيد على واتساب", () => {
  it("بتشيل جملة المبلغ بالكامل لما الإجمالي مجهول", () => {
    const unknown = confirmMessage({ name: "منى", order_no: 71, bundle: "طقم", total: null });
    expect(unknown).not.toContain("بإجمالي");
    expect(unknown).not.toContain("—.");
    expect(unknown).toContain("تحب نأكد الشحن؟");
  });

  it("وبتقول المبلغ لما يكون معروف", () => {
    const known = confirmMessage({ name: "منى", order_no: 71, bundle: "طقم", total: 540 });
    expect(known).toContain("بإجمالي");
  });
});
