// A refund that could never be recorded.
//
// Measured on the live build: a return created with an amount refunded fine; the same return created with
// no amount moved through approval and receiving (the stock came back) and then «سجّل رد المبلغ» answered
// 400 every time. The order stayed «تم الدفع» with the goods already on the shelf.
//
// The cause is a deferred trigger on `store_returns`: `-> refunded` is refused at commit while `amount` is
// null. The route wrote the amount *after* the status call, so the constraint saw null and the whole commit
// was rolled back. The amount has to be on the row before the status moves — and put back if the move is
// refused, so a failed refund leaves the return exactly as it was.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/returns/route.ts"), "utf8");
const status = route.slice(route.indexOf('if (action === "status")'), route.indexOf('if (action !== "create")'));

describe("رد المبلغ على مرتجع اتسجل من غير مبلغ", () => {
  it("المبلغ بيتكتب على الصف قبل نداء الحالة", () => {
    const amountWrite = status.indexOf('update({ amount: refund })');
    const statusCall = status.indexOf('rpc("store_return_set_status"');
    expect(amountWrite).toBeGreaterThan(-1);
    expect(statusCall).toBeGreaterThan(-1);
    expect(amountWrite).toBeLessThan(statusCall);
  });

  it("الكتابة بتتقري، مش بس بتتبعت", () => {
    // A refused update answers with no error and no rows; `.select()` is what makes the answer real.
    expect(status).toContain('update({ amount: refund }).eq("id", id).select("id,amount")');
    expect(status).toContain("pre.data.length === 0");
  });

  it("لو الحالة اترفضت، المبلغ بيرجع زي ما كان", () => {
    const failed = status.slice(status.indexOf("if (done.error) {"), status.indexOf("return NextResponse.json({ ok: false, code: \"return_status_failed\""));
    expect(failed).toContain("previousAmount");
    expect(failed).toContain('update({ amount: previousAmount })');
  });

  it("مفيش مبلغ افتراضي — التاجر هو اللي بيدخله", () => {
    // A guessed refund is money invented; `refunded` without a number stays a refusal with a sentence.
    expect(status).toContain('code: "amount_required"');
    expect(status).toContain("صفر مش رد مبلغ");
  });
});
