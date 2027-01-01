import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseShippingCost } from "./shipping-cost";

describe("تكلفة الشحن الفعلية", () => {
  it("الفاضي «مش مسجّل» مش صفر", () => {
    expect(parseShippingCost("")).toEqual({ ok: true, value: null });
    expect(parseShippingCost(null)).toEqual({ ok: true, value: null });
    expect(parseShippingCost(undefined)).toEqual({ ok: true, value: null });
  });

  it("الصفر معلومة: الشحن ببلاش علينا", () => {
    expect(parseShippingCost(0)).toEqual({ ok: true, value: 0 });
    expect(parseShippingCost("0")).toEqual({ ok: true, value: 0 });
  });

  it("القرش بيتحفظ", () => {
    expect(parseShippingCost("65.5")).toEqual({ ok: true, value: 65.5 });
    // «1,250» غامضة: ألف ومئتين وخمسين ولا 1.25؟ المال الغامض بيتسأل، مايتخمّنش.
    expect(parseShippingCost("1,250").ok).toBe(false);
    expect(parseShippingCost("1250")).toEqual({ ok: true, value: 1250 });
  });

  it("النص الغلط بيترفض بجملة", () => {
    const bad = parseShippingCost("مش عارف");
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.message).toContain("أرقام");
    expect(parseShippingCost("65.999").ok).toBe(false);
    expect(parseShippingCost("999999").ok).toBe(false);
  });

  it("الراوت بيقرا الصف بعد الكتابة ومابيقولش اتحفظ من غير صف", () => {
    const route = readFileSync("app/api/orders/shipping-cost/route.ts", "utf8");
    expect(route).toContain('.select("id,shipping_cost")');
    expect(route).toContain("مفيش صف رجع");
    expect(route).toContain('eq("workspace_id"');
  });
});
