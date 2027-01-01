// «تم الإرجاع» لازم يسيب سجل، وإلا الحالة بتكدب.
//
// العطل اللي اتشاف على الحي (`qa.store.complete`): أوردرين حالتهم `returned`، واحد منهم
// `payment_status = 'paid'`، و`store_returns` **فاضي** — يعني ٤١٤ ج.م محصّلة على شحنة رجعت، ولا سجل
// يقول إنها رجعت. وفحص المطابقة «أوردرات رجع = سجلات إرجاع» طلع ٢ ↔ ٠.
//
// السبب في الكود: الحالة كانت بتتكتب الأول، والمرتجع بيتسجل بعدها، وفشل تسجيله كان بيتكتب في اللوج بس
// والرد يقول نجاح. الاختبارات دي بتمنع الترتيب ده يرجع.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { paymentAfterReturn } from "./return-money";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/orders/status/route.ts"), "utf8");

describe("«تم الإرجاع» = حالة + سجل", () => {
  it("المرتجع بيتسجل **قبل** ما الحالة تتكتب", () => {
    const returnRow = route.indexOf('code: "return_record_failed"');
    const write = route.indexOf("const writeRow = async (row");
    expect(returnRow).toBeGreaterThan(-1);
    expect(write).toBeGreaterThan(-1);
    // الترتيب هو الإصلاح: لو الحالة اتكتبت الأول، فشل السجل بيسيب أوردر «رجع» بلا سجل.
    expect(returnRow).toBeLessThan(write);
  });

  it("فشل تسجيل المرتجع بيمنع تغيير الحالة، والسبب بيرجع", () => {
    expect(route).toMatch(/return_record_failed/);
    expect(route).toMatch(/detail: opened\.error\.message/);
    // ومفيش `console.error` وبعدها نجاح: الفشل بقى `return` قبل الكتابة.
    expect(route).not.toMatch(/return_row_not_opened/);
  });

  it("سطور المرتجع فشلت = الحركة كلها مرفوضة، والصف اللي اتفتح بيتشال", () => {
    expect(route).toMatch(/return_lines_failed/);
    expect(route).toMatch(/await sb\.from\("store_returns"\)\.delete\(\)\.eq\("id", returnId\)/);
  });

  it("المبلغ المسجّل هو المحصّل مش الإجمالي (والإجمالي بديل أخير بس)", () => {
    expect(route).toMatch(/select\("id,status,ship_attempts,workspace_id,total,payment_status,cod_collected"\)/);
    expect(route).toMatch(/const collectedAmount = fromPatch \?\? onRow;/);
  });

  it("أوردر رجع وفلوسه «مدفوع» بيبقى «مستني استرداد»", () => {
    expect(paymentAfterReturn("returned", "paid")).toBe("refund_pending");
    // واللي اتقرر خلاص مايتلمسش.
    expect(paymentAfterReturn("returned", "refunded")).toBeNull();
    expect(paymentAfterReturn("returned", "refund_pending")).toBeNull();
    // وأوردر لسه في الطريق مايتغيّرش.
    expect(paymentAfterReturn("shipped", "paid")).toBeNull();
  });
});
