import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { minusDoes, removedLineNote } from "./cart-quantity";

describe("زرار «−»", () => {
  it("عند 1 بيشيل", () => expect(minusDoes(1)).toBe("remove"));
  it("فوق 1 بينقّص", () => {
    expect(minusDoes(2)).toBe("decrease");
    expect(minusDoes(7)).toBe("decrease");
  });
  it("الجملة بتسمّي المنتج", () => expect(removedLineNote("سيرم")).toContain("سيرم"));
});

describe("السلة بتستعمل القاعدة", () => {
  const cart = readFileSync("components/store/cart-client.tsx", "utf8");
  it("مفيش تثبيت على 1 من غير فعل", () => {
    expect(cart).not.toContain("Math.max(1, item.qty - 1)");
  });
  it("الزرار بيشيل وبيقول", () => {
    expect(cart).toContain("minusDoes(");
    expect(cart).toContain("removedLineNote(");
  });
});
