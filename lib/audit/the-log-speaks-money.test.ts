// الحارس: السجل بيسمّي الحقول بالعربي وبيعرض الفلوس بالعملة، مش أسماء أعمدة وأرقام خام.
import { describe, expect, it } from "vitest";
import { actionLabel, changedKeys, fieldLabel, readableValue } from "./labels";

const money = (amount: number) => `${amount.toFixed(2)} ج.م`;

describe("the activity log", () => {
  it("names the money fields the way the screens do", () => {
    expect(fieldLabel("cod_collected")).toBe("المبلغ المحصّل");
    expect(fieldLabel("total")).toBe("الإجمالي");
    expect(fieldLabel("something_new")).toBe("something_new");
  });

  it("says insert and update in Arabic", () => {
    expect(actionLabel("update")).toBe("تعديل");
    expect(actionLabel("insert")).toBe("إنشاء");
  });

  it("lists only what actually changed", () => {
    expect(changedKeys({ cod_collected: 100.49, total: 414 }, { cod_collected: 75.49, total: 414 })).toEqual(["cod_collected"]);
  });

  it("prints money with the currency, and absence as a dash", () => {
    expect(readableValue("cod_collected", 75.49, money)).toBe("75.49 ج.م");
    expect(readableValue("cod_collected", null, money)).toBe("—");
    expect(readableValue("status", "delivered", money)).toBe("delivered");
  });
});
