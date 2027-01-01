import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { UNCOLLECTED_VIEW, ageLine, owedOf, owedTotal } from "./uncollected";

describe("قايمة الفلوس اللي لسه ماتحصّلتش", () => {
  it("المستحق بيتقرا من الفيو زي ما هو", () => {
    expect(owedOf({ owed: 1325 })).toBe(1325);
    expect(owedOf({ owed: null })).toBeNull();
  });

  it("المجهول مش صفر", () => {
    const sum = owedTotal([{ owed: 414 } as never, { owed: null } as never]);
    expect(sum.total).toBe(414);
    expect(sum.unknown).toBe(1);
  });

  it("العمر بيتقال بالعربي", () => {
    expect(ageLine(0)).toContain("النهاردة");
    expect(ageLine(1)).toContain("يوم");
    expect(ageLine(2)).toContain("يومين");
    expect(ageLine(7)).toContain("7");
    expect(ageLine(null)).toContain("من غير تاريخ");
  });
});

describe("الشاشة بتقرا الفيو مش بتحسب", () => {
  const dashboard = readFileSync("app/dashboard/page.tsx", "utf8");
  it("قراية من الفيو", () => {
    // الاسم جاي من الثابت نفسه، فالشاشة والفيو مايختلفوش لو الاسم اتغيّر.
    expect(dashboard).toContain("UNCOLLECTED_VIEW");
    expect(dashboard).toContain(".from(UNCOLLECTED_VIEW)");
  });
  it("مفيش حساب للمستحق في الشاشة", () => {
    // المستحق جاي من الفيو؛ أي طرح في الشاشة معناه تعريف تاني للدين.
    expect(dashboard).not.toContain("total - ");
    expect(dashboard).toContain("owedOf(");
  });
});
