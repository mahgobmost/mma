// الحارس: شاشة A/B بتقول إن أرقامها مدخلة يدويًا، مش توزيع أوتوماتيك.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("app/experiments/page.tsx", "utf8");

describe("مصدر أرقام A/B", () => {
  it("فيه سطر بيقول إن الأرقام من عند التاجر", () => {
    expect(page).toContain("مابتوزّعش زوار");
    expect(page).toContain("بتكتب عدد المشاهدات والتحويلات");
  });
  it("مفيش ادعاء توزيع أوتوماتيك في النص", () => {
    expect(page).not.toContain("بيوزّع الزوار تلقائيًا");
  });
  it("الأرقام بتتكتب من الشاشة فعلًا (setNumbers)", () => {
    expect(page).toContain("setNumbers(");
  });
});
