// حارس راوت الموافقة على تغيير السعر.
//
// العطل اللي بيمنعه: حد التغيير يتحوّل لرقم في الكود، أو `null` يتعامل كصفر/مسموح من غير ما الشاشة
// تقول إن المراجعة مش شغالة، أو السعر يتعلّم «معتمد» قبل ما ينزل فعلًا.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/pricing/price-changes/route.ts"), "utf8");

describe("راوت تغيير السعر", () => {
  it("الحد بيتقرا من report_finance_settings، مش من رقم في الكود", () => {
    expect(route).toMatch(/report_finance_settings/);
    expect(route).toMatch(/price_change_threshold/);
    // مفيش حد مكتوب كرقم (٥٠٠، ١٠٠٠، ١٠٠…) — الحد قرار المساحة.
    expect(route).not.toMatch(/const\s+THRESHOLD\s*=/);
  });

  it("الحد المش متظبط بيتقال صريح: thresholdState", () => {
    expect(route).toMatch(/thresholdState/);
    expect(route).toMatch(/thresholdState: threshold\.value === null \? "unset" : "set"/);
  });

  it("الاعتماد بينزّل السعر قبل ما الطلب يتعلّم معتمد", () => {
    const approveAt = route.indexOf('if (decision === "approve")');
    const markAt = route.indexOf('status: decision === "approve" ? "approved" : "rejected"');
    expect(approveAt).toBeGreaterThan(-1);
    expect(markAt).toBeGreaterThan(-1);
    // الترتيب هو المعنى: طلب معتمد وسعره مش نازل = ورق بيقول حاجة مش حاصلة.
    expect(approveAt).toBeLessThan(markAt);
  });

  it("القرار من canDecide، والاعتماد الذاتي مرفوض", () => {
    expect(route).toMatch(/canDecide\(/);
    expect(route).toMatch(/self_approval|problem\.ok/);
  });

  it("الكتابة تحت توكن صاحب الطلب، مش بمفتاح السيرفر", () => {
    expect(route).toMatch(/Authorization: `Bearer \$\{token\}`/);
    expect(route).toMatch(/callerOf\(request\)/);
  });
});
