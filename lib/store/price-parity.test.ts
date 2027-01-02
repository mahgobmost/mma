// The price on the screen and the price on the receipt are the same price.
//
// The checkout page read `price` alone while the server charged `shownPrice` (displayed → sale → list),
// so a discounted product was shown at its list price and charged at its sale price. Nothing in the type
// system ties a select list to a pricing function, so the tie is checked here: every storefront read that
// prices a product must carry the columns `shownPrice` reads.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { shownPrice } from "./money";

const root = process.cwd();

const STOREFRONT_READS = [
  "app/s/[slug]/checkout/page.tsx",
  "app/s/[slug]/cart/page.tsx",
  "app/s/[slug]/page.tsx",
  "app/s/[slug]/p/[id]/page.tsx",
  "app/s/[slug]/search/page.tsx",
  "app/s/[slug]/collection/[name]/page.tsx",
];

describe("the shop shows the price it charges", () => {
  for (const file of STOREFRONT_READS) {
    it(`${file} reads the columns shownPrice needs`, () => {
      // The columns can arrive as a literal in `.select("…")` or through a constant the file builds on
      // (`app/s/[slug]/page.tsx` reads `COLUMNS` and `${COLUMNS},stock`). What matters is that the read
      // asks for them at all: a variable is not a missing column, and a test that only understands
      // literals fails on correct code.
      const source = readFileSync(join(root, file), "utf8");
      const calls = (source.match(/\.select\((["'`])[\s\S]*?\1\)/g) ?? []).map((call) =>
        call.replace(/^\.select\(["'`]/, "").replace(/["'`]\)$/, ""),
      );
      const literals = [...source.matchAll(/["'`]([^"'`\n]*)["'`]/g)]
        .map((match) => match[1] ?? "")
        .filter(Boolean);
      // A column list is identifiers and commas. Anything else — prose, JSX, a template with `${}` — is
      // not a select, and counting it would fail on correct code.
      // الأعمدة هنا فيها أرقام (`image_390_url`, `image_800_url`)، فالمعرّف لازم يقبل رقم في النص —
      // وإلا القايمة الصح بتتقري «مش قايمة أعمدة» والتيست بيفشل على كود سليم. النص والـJSX لسه مرفوضين.
      const isColumnList = (text: string) => /^[a-z_*][a-z0-9_]*?(\s*,\s*[a-z_*][a-z0-9_]*)+$/.test(text.trim());
      const named = [...calls, ...literals].filter(isColumnList).filter((text) => text.includes("name") && text.includes("price"));
      expect(named.length, `${file} should read products`).toBeGreaterThan(0);
      for (const text of named) {
        expect(text, `${file}: ${text}`).toContain("sale_price");
        expect(text, `${file}: ${text}`).toContain("displayed_price");
      }
    });
  }

  it("a sale price above the list price is not the price the shop prints", () => {
    // What `products/save` now writes into `displayed_price`.
    expect(shownPrice({ price: 700, sale_price: 800, displayed_price: null })).toBe(700);
    expect(shownPrice({ price: 700, sale_price: 600, displayed_price: null })).toBe(600);
    expect(shownPrice({ price: 700, sale_price: null, displayed_price: null })).toBe(700);
  });

  it("products/save writes the printed price with the same rule it charges by", () => {
    const source = readFileSync(join(root, "app/api/products/save/route.ts"), "utf8");
    expect(source).toMatch(/const displayed = shownPrice\(/);
  });
});
