import { describe, expect, it } from "vitest";
import { errorEventFor } from "./record";

const base = { route: "POST /api/store/order", message: "boom" };

describe("تنقية سجل الأخطاء", () => {
  it("بيشيل التوكن من الرسالة", () => {
    const event = errorEventFor({ ...base, message: "failed for eyJhbGciOi.abc12345.def67890 with 401" })!;
    expect(event.message).not.toContain("eyJhbGciOi");
    expect(event.message).toContain("[jwt]");
  });

  it("بيشيل الإيميل والرقم", () => {
    const event = errorEventFor({ ...base, message: "user mahgob@example.com phone +201061299836 failed" })!;
    expect(event.message).not.toContain("mahgob@example.com");
    expect(event.message).not.toContain("201061299836");
  });

  it("بيشيل مفتاح المنظمة", () => {
    const event = errorEventFor({ ...base, message: "key bm_ABCDEFGH1234 rejected" })!;
    expect(event.message).toContain("[api-key]");
  });

  it("بيمنع تزوير صف: مفيش سطر جديد ولا حرف تحكم", () => {
    const event = errorEventFor({ ...base, message: "line1\nline2\u0000line3" })!;
    expect(event.message).toBe("line1 line2 line3");
  });

  it("بيقصّ الرسالة والسياق", () => {
    const event = errorEventFor({ ...base, message: "x".repeat(5000), context: { a: "y".repeat(5000) } })!;
    expect(event.message.length).toBe(500);
    expect((event.context["a"] ?? "").length).toBe(200);
  });

  it("سياق محدود بـ١٠ مفاتيح", () => {
    const context = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${i}`, "v"]));
    const event = errorEventFor({ ...base, context })!;
    expect(Object.keys(event.context).length).toBe(10);
  });

  it("رسالة فاضية = مفيش حدث، مش صف فاضي", () => {
    expect(errorEventFor({ route: "x", message: "   " })).toBeNull();
    expect(errorEventFor({ route: "", message: "boom" })).toBeNull();
  });
});
