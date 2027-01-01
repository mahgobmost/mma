// الحارس: اللي بيتكتب = اللي بيتحفظ = اللي بيتعرض.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { normaliseDigits, readShippingRate } from "./shipping-rate-input";

describe("سعر المحافظة", () => {
  it("50.5 بيتحفظ 50.5 — مفيش قص ولا تقريب", () => {
    expect(readShippingRate("50.5", "القاهرة")).toEqual({ value: 50.5, problem: null });
    expect(readShippingRate("50.50", "القاهرة")).toEqual({ value: 50.5, problem: null });
    expect(readShippingRate("0.75", "القاهرة")).toEqual({ value: 0.75, problem: null });
  });

  it("أرقام عربية بتتقري", () => {
    expect(normaliseDigits("٥٠.٥")).toBe("50.5");
    expect(readShippingRate("٥٠", "القاهرة")).toEqual({ value: 50, problem: null });
  });

  it("`1,200` آلاف، و`1.200` غامض بيتسأل", () => {
    expect(readShippingRate("1,200", "القاهرة")).toEqual({ value: 1200, problem: null });
    const ambiguous = readShippingRate("1.200", "القاهرة");
    expect(ambiguous.value).toBeNull();
    expect(ambiguous.problem).toContain("غامض");
  });

  it("فاضي = مش بنوصّل، وسالب مرفوض", () => {
    expect(readShippingRate("", "القاهرة")).toEqual({ value: null, problem: null });
    expect(readShippingRate("-5", "القاهرة").problem).toContain("بالسالب");
  });

  it("صفر مسموح (شحن مجاني بفلوس صفر)", () => {
    expect(readShippingRate("0", "القاهرة")).toEqual({ value: 0, problem: null });
  });
});

describe("الشاشة والمسار", () => {
  const screen = readFileSync("app/shipping/page.tsx", "utf8");
  const route = readFileSync("app/api/store/shipping/route.ts", "utf8");

  it("الشاشة بتقرا بالدالة دي، مش بـMath.round", () => {
    expect(screen).toContain("readShippingRate(");
    expect(screen).not.toContain("Math.round(parsed)");
  });

  it("المسار بيرجّع اللي اتخزن فعلًا عشان الشاشة تعرضه", () => {
    expect(route).toContain("rates: stored");
  });

  it("الشاشة بتعيد رسم الحقول من اللي رجع من السيرفر بعد الحفظ", () => {
    expect(screen).toContain("data.rates");
  });
});
