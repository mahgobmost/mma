import { describe, expect, it } from "vitest";
import { slugRetry } from "./slug";

describe("لينك بديل بعد التصادم", () => {
  it("المحاولة الأولى هي اللينك نفسه — مش لازق فيه رقم", () => {
    expect(slugRetry("nour", 0, "9f3c")).toBe("nour");
  });

  it("المحاولة التانية بتزيد ٤ حروف", () => {
    expect(slugRetry("nour", 1, "9f3cab")).toBe("nour-9f3c");
  });

  it("الحروف الغريبة بتتشال من الذيل", () => {
    expect(slugRetry("nour", 1, "9F-3C!!")).toBe("nour-9f3c");
  });

  it("ذيل فاضي بيرجع رقم المحاولة بدل شرطة فاضية", () => {
    expect(slugRetry("nour", 2, "")).toBe("nour-2");
  });
});
