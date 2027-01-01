// الحارس: رفض التحصيل بيسمّي الحالة بالعربي، ومابيسيبش الصمت.
import { describe, expect, it } from "vitest";
import { collectedInput } from "./collection";

const STATUSES = ["new", "confirmed", "preparing", "awaiting_shipment", "shipped", "shipment_returned", "returned", "cancelled"];

describe("رفض التحصيل على أوردر مش متسلّم", () => {
  it("كل حالة ليها جملة عربية بتسمّيها", () => {
    for (const status of STATUSES) {
      const verdict = collectedInput("414", { total: 414, status });
      expect(verdict.ok, status).toBe(false);
      if (verdict.ok) continue;
      // مفيش مفتاح إنجليزي في النص اللي بيتعرض.
      expect(verdict.message, status).not.toContain(`«${status}»`);
      expect(verdict.message, status).toContain("متسلّم");
    }
  });

  it("الجملة بتقول الخطوة اللي بعدها", () => {
    const verdict = collectedInput("414", { total: 414, status: "shipped" });
    if (!verdict.ok) expect(verdict.message).toContain("تم التوصيل");
  });

  it("المتسلّم بيسجّل عادي", () => {
    expect(collectedInput("414", { total: 414, status: "delivered" }).ok).toBe(true);
  });
});
