// Applying a theme repaints the whole shop, and the merchant could not see the shop first.
//
// The gallery drew a mock from the theme's tokens, and the same press that drew the mock also applied it:
// a stray tap on a picture repainted a live storefront. The real storefront already renders any theme
// through `?theme=`, so the preview is that page — her own products, her own words — and applying is its
// own button.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/themes/page.tsx"), "utf8");
const store = readFileSync(join(process.cwd(), "app/s/[slug]/page.tsx"), "utf8");

describe("معاينة الثيم قبل التطبيق", () => {
  it("المتجر بيرندر أي ثيم من الرابط", () => {
    // The preview is the real page, not a second renderer that can drift from it.
    expect(store).toContain("searchParams");
    expect(store).toContain("?.theme");
  });

  it("كل كارت بيفتح المتجر بالثيم ده في تاب جديد", () => {
    expect(page).toContain('href={`/s/${page.slug}?theme=${id}`}');
    // A real anchor, not a window the browser may block (lib/themes/open-store-link.test.ts).
    expect(page).not.toContain("window.open(");
    expect(page).toContain("شوف المتجر بالثيم ده");
  });

  it("الضغط على الصورة مش بيطبّق — التطبيق زراره لوحده", () => {
    const card = page.slice(
      page.indexOf("onClick={() => {\n                    if (active)"),
      page.indexOf("onClick={(event) => { event.stopPropagation(); void use(id); }}"),
    );
    // The card handler selects the theme and nothing else: no write, no navigation.
    expect(card).toContain("setChosen(id)");
    expect(card).not.toContain("use(id)");
    // The apply button does not bubble to the card, and a press in flight is not a second write.
    expect(page).toContain("event.stopPropagation(); void use(id);");
    expect(page).toContain("if (saving) return;");
  });
});
