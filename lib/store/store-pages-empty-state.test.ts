// «مفيش صفحة متجر منشورة بعد — انشري المتجر الأول» كانت جملة بلا زرار.
//
// الشاشة كانت بتقول للتاجر ينشر متجرًا، ومفيش على الشاشة حاجة بتعمل كده: المتجر بيتعمل من «الثيمات»
// بزرار «اعملي متجرك». الجملة فضلت، والزرار اللي بيودّي على المكان الصح اتضاف جنبها.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("app/store-pages/page.tsx", "utf8");

describe("الحالة الفاضية في صفحات المتجر", () => {
  it("بتقول المتجر بيتعمل فين", () => {
    expect(page).toContain("الثيمات");
  });

  it("وفيها زرار بيودّي على شاشة الثيمات", () => {
    expect(page).toMatch(/window\.location\.assign\("\/themes"\)/);
    expect(page).toMatch(/اعملي المتجر/);
  });
});
