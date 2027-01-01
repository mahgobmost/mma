import { describe, expect, it } from "vitest";
import { maintenanceKey, maintenanceState, readMaintenance } from "./maintenance";

describe("وضع الصيانة", () => {
  it("من غير إعداد = المتجر مفتوح", () => {
    expect(maintenanceState(undefined, null)).toBe("off");
    expect(maintenanceState({}, null)).toBe("off");
    expect(maintenanceState({ maintenance: { on: false } }, null)).toBe("off");
  });

  it("مفعّل من غير مفتاح = مقفول للكل", () => {
    expect(maintenanceState({ maintenance: { on: true } }, null)).toBe("closed");
  });

  it("المفتاح الصح بيفتح، والغلط لأ", () => {
    const options = { maintenance: { on: true, key: "abc234" } };
    expect(maintenanceState(options, "abc234")).toBe("bypass");
    expect(maintenanceState(options, "abc235")).toBe("closed");
    expect(maintenanceState(options, "")).toBe("closed");
  });

  it("الرسالة الفاضية = الرسالة الافتراضية", () => {
    expect(readMaintenance({ maintenance: { on: true, message: "   " } }).message).toBeNull();
  });

  it("المفتاح ٢٠ حرف من حروف مش بتتلخبط", () => {
    const key = maintenanceKey();
    expect(key).toHaveLength(20);
    expect(key).toMatch(/^[abcdefghijkmnpqrstuvwxyz23456789]+$/);
  });
});
