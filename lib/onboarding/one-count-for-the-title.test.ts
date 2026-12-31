// «خمس خطوات» في العنوان و«1 من 9 خطوة» في الشارة.
//
// The onboarding title counted the steps in words and the badge counted them in a list, so the two said
// different numbers on the same screen. A number written in a sentence is a number that goes stale the
// first time a step is added; the title now reads the list.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/onboarding/page.tsx"), "utf8");

describe("عنوان الأونبوردنج بيعرف عدده", () => {
  it("مفيش عدد مكتوب بالكلام", () => {
    expect(page).not.toContain("خمس خطوات");
    expect(page).not.toContain("أربع خطوات");
  });

  it("العنوان والشارة من نفس الحساب", () => {
    expect(page).toContain("${toArabicDigits(String(overall.total))} خطوات");
    expect(page).toContain("${toArabicDigits(String(shopSteps.length))} خطوات");
    expect(page).toContain("${toArabicDigits(String(overall.done))} من ${toArabicDigits(String(overall.total))} خطوة");
  });
});
