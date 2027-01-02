// الرجوع من «اتشحن» لـ«تحت المراجعة» تصحيح رقم، مش زرار تراجع.
//
// العطل: الأوردر اللي اتسجلت عليه بوليصة غلط مالهاش طريق رجوع — الخيارات بعد الشحن كانت
// إلغاء · قيد التوصيل · إجراءات أخرى. الرجوع مسموح، بس بشروط: سبب مكتوب، مفيش فلوس اتحصّلت، مفيش
// مرتجع، والحركة بتتسجل في تاريخ الأوردر. و`ship_attempts` مابينزلش: محاولة غلط اتسجلت فعلًا،
// اللي بيتصلّح هو الحالة. والتقارير بتعدّ بالحالة الحالية، فالعدد بيرجع صح لوحده.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { nextStatuses, transitionProblem } from "../cod/lifecycle";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/orders/status/route.ts"), "utf8");
const page = readFileSync(join(root, "app/orders/[id]/page.tsx"), "utf8");
const sales = readFileSync(join(root, "app/api/reports/sales/route.ts"), "utf8");

describe("الرجوع من الشحن", () => {
  it("مسموح في الـstate machine — ومن غير ما يفتح شحن تاني", () => {
    expect(transitionProblem("shipped", "new")).toBeNull();
    expect(nextStatuses("shipped")).toContain("new");
    // المسار مابينزّلش العدّاد: محاولة الشحن الغلط فضلت محاولة.
    expect(route).not.toMatch(/ship_attempts = \(current\.ship_attempts \?\? 0\) - 1/);
    expect(route).toContain('if (target === "shipped") patch.ship_attempts = (current.ship_attempts ?? 0) + 1;');
  });

  it("بسبب مكتوب إلزامي، ومرفوض من غيره", () => {
    expect(route).toContain('rollbackReason = String(body.reason ?? body.note ?? "").trim().slice(0, 300);');
    expect(route).toContain('code: "reason_required"');
    expect(page).toContain("سبب الرجوع (مطلوب)");
    expect(page).toContain("disabled={!rollbackReason.trim()}");
  });

  it("وممنوع لو فيه فلوس أو مرتجع", () => {
    expect(route).toContain('["paid", "refund_pending", "refunded"].includes(String(row?.payment_status ?? ""))');
    expect(route).toMatch(/const hasMoney = \(Number\.isFinite\(collected\) && collected > 0\)/);
    expect(route).toContain('from("store_returns").select("id").eq("order_id", orderId)');
    expect(route).toContain('code: "rollback_blocked"');
  });

  it("والحركة بتتسجل في تاريخ الأوردر بالسبب", () => {
    expect(route).toContain("`رجوع لـ«تحت المراجعة»: ${rollbackReason}`");
  });

  it("والتقارير بتعدّ بالحالة الحالية، فالعدد بيرجع صح لوحده", () => {
    // لو التقرير كان بيعدّ بتاريخ `shipped_at`، الرجوع كان هيسيب الرقم غلط للأبد.
    expect(sales).toContain("normalizeOrderState(row.status)");
    expect(sales).not.toMatch(/shipped_at/);
  });
});
