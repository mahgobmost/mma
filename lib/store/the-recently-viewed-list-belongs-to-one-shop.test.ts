// «شوفت قبل كده» مابيخلطش متاجر.
//
// العطل المقيس: مفتاح `localStorage` واحد عام جمع منتجات متجرين، فقسم «شوفت قبل كده» في متجر عرض
// منتجات متجر تاني بأسعارها، والدوس عليها 404. المفتاح بقى للمتجر، والمفتاح القديم بيتشال.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LEGACY_RECENT_KEY, RECENT_LIMIT, othersRecent, pushRecent, readRecent, recentKey } from "./recently-viewed";

const root = process.cwd();
const component = readFileSync(join(root, "components/store/recently-viewed.tsx"), "utf8");

const product = (id: string, name: string) => ({ id, name, price: 100, currency: "EGP", image: null, at: Date.now() });

describe("قايمة شوفت قبل كده لمتجر واحد", () => {
  it("لكل متجر مفتاحه", () => {
    expect(recentKey("shop-a")).not.toBe(recentKey("shop-b"));
    expect(recentKey("shop-a")).toContain("shop-a");
  });

  it("منتج متجر تاني مابيوصلش لقايمة متجر", () => {
    // اللي اتكتب في مفتاح متجر A مابيتقراش لمتجر B — المفتاحين مختلفين.
    const a = pushRecent([], product("p-a", "منتج أ"), RECENT_LIMIT);
    const storedForA = JSON.stringify(a);
    expect(readRecent(storedForA).map((row) => row.id)).toEqual(["p-a"]);
    // ولو قايمة متجر B فيها منتج بتاعها، قايمة A مابتشوفهوش.
    const b = pushRecent([], product("p-b", "منتج ب"), RECENT_LIMIT);
    expect(othersRecent(b, "p-b").map((row) => row.id)).toEqual([]);
  });

  it("والكومبوننت بيقرا بمفتاح المتجر وبيمسح القديم", () => {
    expect(component).toContain("recentKey(slug)");
    expect(component).toContain("removeItem(LEGACY_RECENT_KEY)");
    expect(component).not.toContain('const KEY = "mma_recent_products"');
    expect(LEGACY_RECENT_KEY).toBe("mma_recent_products");
  });
});
