// «cta_library_short ( 0 نداء — المكتبة لازم ٦ على الأقل، والمرحلة دي اللي بتبنيها.)» — دي جملة لمبرمج.
// اللي يتعرض على الشاشة: «المرحلة محتاجة ٦ عناوين إعلانية والمخرج فيه ٠ — بيعيد المحاولة».
// الاختبار: لو بعتها لواحد مش مبرمج، يفهم إيه اللي حصل وإيه اللي يحصل بعد كده.
import { describe, expect, it } from "vitest";
import { errorCodesOf, retryMessage, stageRefusalForUser } from "./retry-reason";

describe("الرفض بيتقال بالعربي وبعدد", () => {
  it("الكوتة الناقصة بتتقال بعددين", () => {
    const text = stageRefusalForUser(["cta_library_short: 0 نداء — المكتبة لازم ٦ على الأقل", "faq_short: 1 سؤال — لازم ٥"]);
    expect(text).toContain("محتاجة 6 عناوين إعلانية والمخرج فيه 0");
    expect(text).toContain("محتاجة 5 أسئلة وأجوبة والمخرج فيه 1");
    expect(text).toContain("بيعيد المحاولة");
    // ومفيش اسم حقل من الكود في اللي بيتعرض.
    expect(text).not.toContain("cta_library_short");
  });

  it("ومفتاح الحقل مايظهرش للمستخدم", () => {
    expect(stageRefusalForUser(["tagline_missing: مفيش messaging.tagline"])).not.toContain("messaging.tagline");
  });

  it("ورسالة المرحلة الفاشلة بتتفك لأكواد", () => {
    const codes = errorCodesOf("المخرج مش مقبول: cta_library_short: 0 نداء · faq_short: 0 سؤال");
    expect(codes[0]).toContain("cta_library_short");
    expect(codes).toHaveLength(2);
  });

  it("والرسالة اللي بتتبني للمستخدم بتعدّي من هنا", () => {
    expect(retryMessage(["faq_short: 2 سؤال — لازم ٥"], "invalid_output")).toContain("محتاجة 5 أسئلة");
  });

  it("والحالة اللي مالهاش عدد بترجع للقايمة العربية زي ما هي", () => {
    expect(retryMessage(["missing_field:facts"], "invalid_output")).toContain("حقل مطلوب ناقص");
  });
});
