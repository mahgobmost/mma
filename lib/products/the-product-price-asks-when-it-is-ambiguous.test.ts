// الحارس على حقل سعر المنتج نفسه — مش على الكمبوننت في العزل.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { firstAmbiguousField, readMoneyInput } from "./money-fields";

describe("سعر المنتج", () => {
  it("`1.200` مايتحفظش — بيتسأل", () => {
    const read = readMoneyInput("1.200", "السعر");
    expect(read.value).toBeNull();
    expect(read.problem).toContain("غامض");
    expect(read.problem).toContain("1.2");
    expect(read.problem).toContain("1200");
  });

  it("`1,200` آلاف، مش غامض", () => {
    expect(readMoneyInput("1,200", "السعر")).toEqual({ value: 1200, problem: null });
  });

  it("`1200` و`1.2` عاديين", () => {
    expect(readMoneyInput("1200", "السعر")).toEqual({ value: 1200, problem: null });
    expect(readMoneyInput("1.2", "السعر")).toEqual({ value: 1.2, problem: null });
  });

  it("`-5` مرفوض و`0` مسموح", () => {
    expect(readMoneyInput("-5", "السعر").problem).toContain("بالسالب");
    expect(readMoneyInput("0", "السعر")).toEqual({ value: 0, problem: null });
  });

  it("فاضي = null من غير رسالة", () => {
    expect(readMoneyInput("", "السعر")).toEqual({ value: null, problem: null });
  });

  it("أول حقل غامض بيتحدد عشان الزرار يقفل", () => {
    expect(firstAmbiguousField([["السعر", "1.200"], ["قبل الخصم", "899"]])).toBe("السعر");
    expect(firstAmbiguousField([["السعر", "699"]])).toBeNull();
  });
});

describe("الفورم بيستعمل الحارس ده، والزرار بيقفل", () => {
  const form = readFileSync("app/products/product-form.tsx", "utf8");
  it("مسار الحفظ بيقرا بالدالة، مش بـparseMoney على طول", () => {
    expect(form).toContain("readMoneyInput(");
    expect(form).toContain("firstAmbiguousField(");
  });
  it("زرار الحفظ مقفول بسبب مكتوب لما السعر غامض", () => {
    expect(form).toMatch(/disabled=\{[^}]*ambiguous/);
    expect(form).toContain("data-why");
  });
});
