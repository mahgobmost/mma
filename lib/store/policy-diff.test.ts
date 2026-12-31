import { describe, expect, it } from "vitest";
import { policyMismatch } from "./policy-diff";

describe("سياسات الصفحة بعد الحفظ", () => {
  it("كل حاجة اتكتبت: مفيش فرق", () => {
    expect(policyMismatch({ shipping: "٤٨ ساعة" }, { shipping: "٤٨ ساعة" }, [])).toEqual([]);
  });

  it("سياسة اتبعتت ومارجعتش بتتقارن وبتتبلّغ", () => {
    expect(policyMismatch({ returns: "١٤ يوم" }, { returns: "٧ أيام" }, [])).toEqual(["returns"]);
  });

  it("سياسة اتمسحت ولسه موجودة بتتبلّغ", () => {
    expect(policyMismatch({}, { returns: "٧ أيام" }, ["returns"])).toEqual(["returns"]);
  });
});
