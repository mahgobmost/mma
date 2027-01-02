// لما الكتابة تفشل في نصها، الشاشة ممنوع تقول «مفيش حاجة اتغيرت» وهي مش متأكدة.
//
// `orders/amount` بيكتب الإجمالي الأول وبعده السطر، ولو السطر فشل بيرجّع الإجمالي. لو الرجوع نفسه فشل،
// الإجمالي الجديد قعد والسطر على كميته القديمة — والرسالة القديمة كانت بتقول «مفيش حاجة اتغيرت». ده
// كلام مش حقيقي على شاشة فلوس: التاجر يمشي وهو مطمّن على أوردر اتغيّر نصّه.
//
// وعدّاد الكوبون: `uses_count + 1` على قيمة اتقرت قبل كده بيخلي أوردرين متزامنين يكتبوا نفس الرقم.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("فشل الكتابة بيقول الحقيقة", () => {
  const route = read("app/api/orders/amount/route.ts");

  it("لو رجوع الإجمالي فشل، الحالة «مش معروفة» مش «مفيش حاجة اتغيرت»", () => {
    expect(route).toContain("amount_state_unknown");
    expect(route).toContain("مش عارف إذا التعديل تم كامل");
    // فشل الرجوع بيرجع قبل الرسالة القديمة: `amount_state_unknown` لازم تيجي قبل «مفيش حاجة اتغيرت»،
    // فالرسالة القديمة تبقى للحالة الوحيدة اللي بقت صحيحة — لما الرجوع نجح.
    const unknownAt = route.indexOf("amount_state_unknown");
    // آخر ظهور للجملة هو الرسالة الفعلية (الظهور الأول تعليق بيشرح العيب القديم).
    const legacyAt = route.lastIndexOf("مفيش حاجة اتغيرت");
    expect(unknownAt).toBeGreaterThan(0);
    expect(legacyAt).toBeGreaterThan(unknownAt);
    expect(route.slice(route.indexOf("const revert = await sb"), unknownAt)).toContain("if (revert.error)");
  });

  it("والعدّاد بيتكتب من عدد صفوف الاستهلاك، مش من قيمة قديمة + 1", () => {
    for (const path of ["app/api/landing/order/route.ts", "app/api/store/cart-order/route.ts"]) {
      const source = read(path);
      expect(source).not.toContain("uses_count: coupon.uses_count + 1");
      expect(source).toContain("uses_count: total.count");
    }
  });
});
