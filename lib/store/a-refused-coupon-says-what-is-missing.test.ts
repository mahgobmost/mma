// الكود المرفوض لازم يقول السبب بالرقم، مش «الكود ده ماتقبلش».
//
// قياس على الحي `034c692` (مساحة QA، ٢ يناير ٢٠٢٧):
//   * كوبون بحد أدنى ٥٠٠ على سلة ٤٠٠ → «الكود ده ماتقبلش على الأوردر ده.»
//   * كوبون «مرة واحدة لكل عميل» على سلة ٨٠٠ بنفس الرقم → نفس الجملة العامة.
// `couponCheck` بيرجّع السبب بالظبط (البضاعة كام · ناقص كام · استخدمتيه قبل كده · خلص عدد استخداماته)،
// والشاشة كانت بترمي السبب وتقرا الجدول العام، فالعميل عنده مشكلة ومش عنده اللي يعمله.
import { describe, expect, it } from "vitest";
import { REFUSAL_MESSAGES, refusalMessage } from "./refusal-message";

const fallback = "جرّب تاني.";

describe("a refused coupon says why", () => {
  it("keeps the shortfall the coupon check computed", () => {
    const said =
      "الكود ده بيتفعّل لما البضاعة توصل 500 جنيه — البضاعة في السلة 400 جنيه، ناقص 100 جنيه. الشحن مش محسوب في الحد.";
    expect(refusalMessage("coupon_refused", said, fallback)).toBe(said);
  });

  it("keeps the per-customer reason", () => {
    expect(refusalMessage("coupon_refused", "الكود ده استخدمتيه قبل كده.", fallback)).toBe(
      "الكود ده استخدمتيه قبل كده.",
    );
  });

  it("keeps the exhausted-uses reason", () => {
    expect(refusalMessage("coupon_refused", "الكود ده خلص عدد استخداماته.", fallback)).toBe(
      "الكود ده خلص عدد استخداماته.",
    );
  });

  it("falls back to the plain sentence when the server has nothing usable", () => {
    expect(refusalMessage("coupon_refused", "", fallback)).toBe(REFUSAL_MESSAGES.coupon_refused);
    expect(
      refusalMessage("coupon_refused", "discount_exceeds_coupon: الكوبون SAVE10 قيمته 38.50", fallback),
    ).toBe(REFUSAL_MESSAGES.coupon_refused);
  });

  it("leaves the other refusal codes on their own sentences", () => {
    expect(refusalMessage("shipping_rate_missing", "نص السيرفر", fallback)).toBe(
      REFUSAL_MESSAGES.shipping_rate_missing,
    );
    expect(refusalMessage("coupon_expired", "نص السيرفر", fallback)).toBe(REFUSAL_MESSAGES.coupon_expired);
  });
});
