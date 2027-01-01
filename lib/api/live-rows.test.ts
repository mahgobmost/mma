// A deleted product leaves the shop, and the storefront keeps working before the column exists.
//
// The filter is `deleted_at is null`. Applied before the migration that adds the column, PostgREST refuses
// the whole read — so the storefront would go dark between the deploy and the migration. The narrow read
// is tried first, the wide one only when the missing column is what failed, and every other error is
// returned as it is instead of being read as «nothing deleted».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { liveRows, missingDeletedAt } from "@/lib/api/live-rows";

type Rows = { data: Array<{ id: string }> | null; error: unknown };

const MISSING = { message: "column store_products.deleted_at does not exist", code: "42703" };
const OTHER = { message: "canceling statement due to statement timeout", code: "57014" };

describe("the soft-delete filter survives its own migration", () => {
  it("recognises the missing column and nothing else", () => {
    expect(missingDeletedAt(MISSING)).toBe(true);
    expect(missingDeletedAt({ message: "Could not find the 'deleted_at' column of 'store_products' in the schema cache" })).toBe(true);
    expect(missingDeletedAt(OTHER)).toBe(false);
    expect(missingDeletedAt("network down")).toBe(false);
  });

  it("reads narrow when the column is there", async () => {
    let wideCalled = false;
    const result = await liveRows<Rows>(
      async () => ({ data: [{ id: "a" }], error: null }),
      async () => {
        wideCalled = true;
        return { data: [{ id: "a" }, { id: "b" }], error: null };
      },
    );
    expect(result.data).toEqual([{ id: "a" }]);
    expect(wideCalled).toBe(false);
  });

  it("falls back to the wide read only for the missing column", async () => {
    const missing = await liveRows<Rows>(
      async () => ({ data: null, error: MISSING }),
      async () => ({ data: [{ id: "a" }], error: null }),
    );
    expect(missing.data).toEqual([{ id: "a" }]);
    const other = await liveRows<Rows>(
      async () => ({ data: null, error: OTHER }),
      async () => ({ data: [{ id: "a" }], error: null }),
    );
    expect(other.error).toBe(OTHER);
  });

  it("every read that feeds a shop filters the deleted rows", () => {
    const files = [
      "app/api/landing/publish/route.ts",
      "app/api/landing/preview/route.ts",
      "app/api/returns/catalog/route.ts",
      "app/api/studio/products/route.ts",
      "app/api/store/order/route.ts",
      "app/api/store/cart-order/route.ts",
      "app/api/store/review/route.ts",
      "app/api/products/sync/route.ts",
      "app/api/inventory/adjust/route.ts",
      "lib/landing/sitemap-entries.ts",
    ];
    for (const file of files) {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      expect(source, `${file} لازم يستثني المنتج الممسوح`).toContain('is("deleted_at", null)');
      expect(source, `${file} لازم يقرا بالطريقتين`).toContain("liveRows(");
    }
  });
});

describe("the stock a page is capped by comes from a product that is still in the shop", () => {
  it("the sync reads its stock match through the same filter", () => {
    const source = readFileSync(join(process.cwd(), "app/api/products/sync/route.ts"), "utf8");
    // Both matches — by the product's own URL, and by an exact name — leave a deleted product out.
    expect((source.match(/is\("deleted_at", null\)/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(source).toContain("liveRows(");
  });

  it("a report may still name a deleted product, because an old order sold it", () => {
    const sales = readFileSync(join(process.cwd(), "app/api/reports/sales/route.ts"), "utf8");
    expect(sales).toContain('from("store_products").select("id,name")');
    expect(sales).not.toContain("deleted_at");
  });
});
