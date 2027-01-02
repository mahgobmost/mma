import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("app/s/[slug]/p/[id]/page.tsx", "utf8");

describe("شريط الوعود على صفحة المنتج", () => {
  it("بيترسم مرة واحدة بس — الشرائح التلاتة مش مكررة تحت الزرار", () => {
    const badges = page.match(/<TrustBadges/g) ?? [];
    expect(badges.length).toBe(1);
    expect(page).not.toContain("<StoreSellingPoints");
  });
  it("وبيحمل كلام التاجر: الضمان ومدة الاسترجاع", () => {
    expect(page).toContain("warranty={store.body?.options?.warranty ?? null}");
    expect(page).toContain("returnsDays={store.body?.options?.returnsDays ?? null}");
  });
});
