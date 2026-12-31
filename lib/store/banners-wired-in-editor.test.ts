// البانرات: الفورم موجودة، ومحدش وصّلها.
//
// الستور بيعرض سلايدر من زمان، والبانرات بتتحفظ في `options.banners` — ومفيش شاشة بتكتب المفتاح ده.
// الفورم (`app/themes/store-banners.tsx`) اتعمل، والشاشة (`app/themes/page.tsx`) ماكانتش بتنادي عليه.
// واختبار ده بيثبّت التوصيل: قراءة، عرض، وحفظ **بدمج** — لأن `options` فيها الشحن والتواصل والمنيو.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("app/themes/page.tsx", "utf8");

describe("بانرات المتجر", () => {
  it("الشاشة بتحمّل البانرات من options", () => {
    expect(page).toContain("readBanners");
    expect(page).toMatch(/setBanners\(draftsOf\(body\?\.options\)\)/);
  });

  it("وبتعرض الفورم", () => {
    expect(page).toMatch(/<StoreBanners[\s\S]{0,300}value=\{banners\}/);
    expect(page).toMatch(/onChange=\{setBanners\}/);
    expect(page).toMatch(/onSave=\{\(\) => void saveBanners\(\)\}/);
  });

  it("والحفظ بيقرا body طازة ويدمج options", () => {
    const save = page.slice(page.indexOf("async function saveBanners()"));
    expect(save.indexOf('select("body")')).toBeLessThan(save.indexOf("bannersToSave(banners)"));
    expect(save).toContain("...((body.options as Record<string, unknown> | undefined) ?? {})");
    expect(save).toContain("banners: bannersToSave(banners)");
  });

  it("ومافيش استبدال لـoptions بالبانرات لوحدها", () => {
    expect(page).not.toMatch(/options:\s*\{\s*banners:/);
  });
});
