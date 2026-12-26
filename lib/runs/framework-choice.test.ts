import { describe, expect, it } from "vitest";
import { frameworkChoiceErrors, frameworkInstruction, frameworkReasonEnabled, readFrameworkChoice } from "./framework-choice";

const ON = { FRAMEWORK_REASON: "on" };
const OFF = {};

const good = {
  frameworks_used: ["JTBD", "AIDA"],
  framework_reason: "استخدمت JTBD لأنه بيسأل عن المهمة اللي العميل بيشتري عشانها، وسيبت AIDA بدل الـFunnel الكلاسيكي لأنه بيقطع القرار لخطوات أوضح للمرحلة دي.",
};

describe("frameworkReasonEnabled", () => {
  it("is off unless the setting says on", () => {
    expect(frameworkReasonEnabled(OFF)).toBe(false);
    expect(frameworkReasonEnabled({ FRAMEWORK_REASON: "true" })).toBe(false);
    expect(frameworkReasonEnabled(ON)).toBe(true);
  });
});

describe("frameworkChoiceErrors — off", () => {
  it("changes nothing when the setting is off", () => {
    expect(frameworkChoiceErrors({ frameworks_used: [], framework_reason: null }, OFF)).toEqual([]);
    expect(frameworkChoiceErrors({}, OFF)).toEqual([]);
  });
});

describe("frameworkChoiceErrors — on", () => {
  it("accepts a reason that names a used framework and says why", () => {
    expect(frameworkChoiceErrors(good, ON)).toEqual([]);
  });
  it("refuses an output with no framework named", () => {
    const errors = frameworkChoiceErrors({ frameworks_used: [], framework_reason: good.framework_reason }, ON);
    expect(errors.some((e) => e.startsWith("framework_missing"))).toBe(true);
  });
  it("refuses a missing reason", () => {
    const errors = frameworkChoiceErrors({ frameworks_used: ["JTBD"] }, ON);
    expect(errors.some((e) => e.startsWith("framework_reason_missing"))).toBe(true);
  });
  it("refuses a reason too short to be one", () => {
    const errors = frameworkChoiceErrors({ frameworks_used: ["JTBD"], framework_reason: "لأنه مناسب" }, ON);
    expect(errors.some((e) => e.startsWith("framework_reason_short"))).toBe(true);
  });
  it("refuses a boilerplate sentence", () => {
    const errors = frameworkChoiceErrors({ frameworks_used: ["JTBD"], framework_reason: "الفريمورك مناسب للمرحلة" }, ON);
    expect(errors.some((e) => e.startsWith("framework_reason_boilerplate"))).toBe(true);
  });
  it("refuses a reason about some other framework", () => {
    const errors = frameworkChoiceErrors(
      { frameworks_used: ["JTBD"], framework_reason: "استخدمت AIDA لأنه بيقسم الرسالة لأربع خطوات واضحة للجمهور، وسيبت غيره بدل كده." },
      ON,
    );
    expect(errors.some((e) => e.startsWith("framework_reason_unrelated"))).toBe(true);
  });
  it("refuses a description with no causal link", () => {
    const errors = frameworkChoiceErrors(
      { frameworks_used: ["JTBD"], framework_reason: "الفريمورك ده بيسأل عن المهمة اللي العميل بيشتريها وبيوصل للدافع الحقيقي ورا الشراء" },
      ON,
    );
    expect(errors.some((e) => e.startsWith("framework_reason_no_why"))).toBe(true);
  });
  it("refuses a reason that never says what it beat", () => {
    const errors = frameworkChoiceErrors(
      { frameworks_used: ["JTBD"], framework_reason: "استخدمت JTBD لأنه بيسأل عن المهمة اللي العميل بيشتري عشانها وبيوصل للدافع الحقيقي ورا الشراء" },
      ON,
    );
    expect(errors.some((e) => e.startsWith("framework_reason_no_alternative"))).toBe(true);
    expect(errors.some((e) => e.startsWith("framework_reason_no_why"))).toBe(false);
  });
  it("matches a framework name across Arabic spelling drift", () => {
    const errors = frameworkChoiceErrors(
      { frameworks_used: ["مصفوفة الأنصوف"], framework_reason: "اخترت مصفوفة الانصوف لأنها بتقارن البدائل على معايير واضحة بدل الاختيار بالإحساس." },
      ON,
    );
    expect(errors.some((e) => e.startsWith("framework_reason_unrelated"))).toBe(false);
  });
});

describe("readFrameworkChoice", () => {
  it("de-duplicates names that differ only in spelling", () => {
    expect(readFrameworkChoice({ frameworks_used: ["JTBD", " jtbd ", "AIDA"] }).frameworks).toEqual(["JTBD", "AIDA"]);
  });
  it("treats a blank reason as missing", () => {
    expect(readFrameworkChoice({ frameworks_used: ["JTBD"], framework_reason: "   " }).reason).toBeNull();
  });
  it("ignores non-string entries instead of failing the stage on the type", () => {
    expect(readFrameworkChoice({ frameworks_used: ["JTBD", 3, null] }).frameworks).toEqual(["JTBD"]);
  });
});

describe("frameworkInstruction", () => {
  it("names the field and the rule", () => {
    const text = frameworkInstruction();
    expect(text).toContain("framework_reason");
    expect(text).toContain("بدل");
  });
});
