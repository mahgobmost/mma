// الشعار (messaging.tagline) كان بيتطلب بكلام في البرومبت، والموديل بيسيبه. جرّبنا عليه تلات حاجات:
// الطلب في التعليمة (سابه)، «صلّح الناقص» (رجّع ٤٣٥ حرف كلام عن اللي عمله)، والحد الأدنى (نثر تاني).
// اللي بيشتغل هو نفس اللي بيشتغل في القوايم: نداء واحد للحقل ده بس، بحدوده وبشكله.
import { describe, expect, it } from "vitest";
import { SCALAR_TOP_UPS, scalarValueOf, withScalarValue } from "./execute";

describe("الحقل الناقص بيتطلب لوحده", () => {
  it("الشعار معلن كحقل مفرد لـagent_11، بحد ٨ كلمات", () => {
    const scalars = SCALAR_TOP_UPS.agent_11 ?? [];
    const tagline = scalars.find((row) => row.field === "messaging.tagline");
    expect(tagline).toBeTruthy();
    expect(tagline!.maxWords).toBe(8);
    // الطلب بيقول الشكل بوضوح: سطر واحد، من غير شرح ولا ترقيم.
    expect(tagline!.ask).toContain("سطر واحد");
    expect(tagline!.ask).toContain("٨ كلمات");
  });

  it("بيقرا القيمة المفردة من نفس مكان البوابة", () => {
    const output = { brand_brain_updates: [{ field: "messaging.tagline", value: "ساعتك اللي بتكمّل شياكتك" }] };
    expect(scalarValueOf(output, "messaging.tagline")).toBe("ساعتك اللي بتكمّل شياكتك");
    expect(scalarValueOf(output, "messaging.cta_library")).toBe("");
  });

  it("وبيكتبها في مكانها من غير ما يمسح اللي جنبها", () => {
    const output = { brand_brain_updates: [{ field: "messaging.core_message", value: "رسالة" }] };
    const next = withScalarValue(output, "messaging.tagline", "سطر الشعار") as { brand_brain_updates: Array<{ field: string; value: string }> };
    expect(next.brand_brain_updates).toHaveLength(2);
    expect(next.brand_brain_updates.find((row) => row.field === "messaging.tagline")!.value).toBe("سطر الشعار");
    expect(next.brand_brain_updates.find((row) => row.field === "messaging.core_message")!.value).toBe("رسالة");
  });

  it("والنداء بيسأل عن الحقل بس — مفيش «صلّح الناقص»", () => {
    const ask = (SCALAR_TOP_UPS.agent_11 ?? [])[0]?.ask ?? "";
    expect(ask).not.toContain("صلّح");
    expect(ask).toContain("من غير شرح");
  });
});
