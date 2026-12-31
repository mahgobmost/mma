// النشر بيكتب الثيم على أعلى `body`، مش جوه `options`.
//
// الستور بيقرا `body.theme` و`body.themeOverrides` (app/s/[slug]/page.tsx، app/store-pages/page.tsx)،
// والنشر كان بيحطهم جوه `options` — فكل لون ومقاس ووزن غيّره التاجر في المحرر اتحفظ، واتنشر، وعمره
// ما وصل الصفحة. وكمان كان بيرمي أي ثيم مش من تلات حروف وهمية (`["a","b","c"]`) — والأسماء الحقيقية
// `linen-clean` و`bloom-soft`.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const route = readFileSync("app/api/landing/publish/route.ts", "utf8");
const storefront = readFileSync("app/s/[slug]/page.tsx", "utf8");
const editor = readFileSync("app/themes/page.tsx", "utf8");

describe("نشر الصفحة", () => {
  it("بيحط الثيم والتخصيص على أعلى body في الكتابتين", () => {
    const writes = route.match(/body: \{[^\n]*render_version: RENDER_VERSION[^\n]*\}/g) ?? [];
    expect(writes.length).toBeGreaterThanOrEqual(2);
    for (const line of writes) {
      expect(line).toContain("...(theme ? { theme } : {})");
      expect(line).toContain("...(themeOverrides ? { themeOverrides } : {})");
    }
  });

  it("وبيتحقق من كتالوج الثيمات، مش من تلات حروف", () => {
    expect(route).toContain("Object.prototype.hasOwnProperty.call(ALL_THEMES, suppliedTheme)");
    expect(route).not.toContain('["a", "b", "c"]');
    expect(route).not.toContain('["a","b","c"]');
  });

  it("ومافيش نسخة بتفضل جوه options", () => {
    expect(route).toContain('if ("theme" in supplied) delete supplied.theme');
    expect(route).toContain('if ("themeOverrides" in supplied) delete supplied.themeOverrides');
  });
});

describe("القراءة", () => {
  it("الستور بيقرا التخصيص القديم اللي تحت options كمان", () => {
    expect(storefront).toMatch(/body\.themeOverrides \?\? \(store\.body\.options as \{ themeOverrides\?: unknown \} \| undefined\)\?\.themeOverrides/);
  });

  it("والمحرر بيفتح على اللي الصفحة شايلاه فعلًا", () => {
    expect(editor.match(/body\?\.themeOverrides \?\? body\?\.options\?\.themeOverrides/g)?.length).toBe(2);
  });
});
