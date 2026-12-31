// A pixel belongs to a shop, not to the workspace.
//
// The settings card read the newest published page — one row — and wrote `body.options.pixels` on it. In a
// workspace with three shops, one shop got the pixel and two reported nothing, and the screen never said it
// was writing to a single row. One pixel counting two shops' purchases measures neither, so the choice is
// explicit when there is a choice.
import { describe, expect, it } from "vitest";
import { mergeStoreOptions, pickStore, readStoreOptions, type StoreRow } from "./store-options";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const shops: StoreRow[] = [
  { id: "shop-1", slug: "first", body: { slug: "first", options: { pixels: { meta: "111111111111111" }, currency: "EGP" } } },
  { id: "shop-2", slug: "second", body: { slug: "second", options: { pixels: {}, currency: "EGP" } } },
  { id: "shop-3", slug: "third", body: { slug: "third", options: { pixels: { tiktok: "CABCDEFGHIJKLMNOPQRS" }, currency: "SAR" } } },
];

describe("البيكسل لكل متجر", () => {
  it("متجر واحد منشور بيتختار لوحده", () => {
    const pick = pickStore([shops[1] as StoreRow], null);
    expect(pick.ok).toBe(true);
    if (pick.ok) {
      expect(pick.row.id).toBe("shop-2");
      expect(pick.auto).toBe(true);
    }
  });

  it("أكتر من متجر ومفيش اختيار: رفض بالاسم مش كتابة على واحد عشوائي", () => {
    const pick = pickStore(shops, null);
    expect(pick.ok).toBe(false);
    if (!pick.ok) {
      expect(pick.code).toBe("choose_store");
      expect(pick.message).toContain("اختاري المتجر");
    }
  });

  it("مفيش متجر منشور خالص", () => {
    const pick = pickStore([], null);
    expect(pick.ok).toBe(false);
    if (!pick.ok) expect(pick.code).toBe("no_store");
  });

  it("الحفظ على المتجر التاني: هو اللي بيتغيّر، والأول والتالت زي ما هما", () => {
    const before = structuredClone(shops);
    const pick = pickStore(shops, "shop-2");
    expect(pick.ok).toBe(true);
    if (!pick.ok) return;
    expect(pick.row.id).toBe("shop-2");
    expect(pick.auto).toBe(false);

    // The payload the screen sends: this row's body, with the two fields replaced.
    const payload = mergeStoreOptions(pick.row.body ?? null, { pixels: { meta: "222222222222222" }, currency: "AED" });
    const after = shops.map((row) => (row.id === pick.row.id ? { ...row, body: payload } : row));

    // The chosen shop carries the new values.
    const chosen = readStoreOptions(after.find((row) => row.id === "shop-2")?.body?.options);
    expect(chosen.pixels.meta).toBe("222222222222222");
    expect(chosen.currency).toBe("AED");

    // The other two are byte-for-byte what they were: a save on one shop never touches another's pixel.
    expect(after.find((row) => row.id === "shop-1")).toEqual(before.find((row) => row.id === "shop-1"));
    expect(after.find((row) => row.id === "shop-3")).toEqual(before.find((row) => row.id === "shop-3"));
    expect(readStoreOptions(after[0]?.body?.options).pixels.meta).toBe("111111111111111");
    expect(readStoreOptions(after[2]?.body?.options).pixels.tiktok).toBe("CABCDEFGHIJKLMNOPQRS");
  });

  it("الشاشة بتقرا كل المتاجر المنشورة، والكتابة على الصف المختار بس", () => {
    const source = readFileSync(join(process.cwd(), "components/store/store-settings.tsx"), "utf8");
    // The read ends at `.order(...)` with no `.limit(1)` and no `.maybeSingle()`: every published shop.
    expect(source).toMatch(/\.order\("created_at", \{ ascending: false \}\);/);
    expect(source).not.toMatch(/\.limit\(1\)\s*\n\s*\.maybeSingle/);
    expect(source).toContain('slug:body->>slug');
    // The choice goes through the one function that decides it.
    expect(source).toContain("pickStore(stores, chosenId)");
    // And the write is scoped to the row it decided on — one call to the settings route, carrying that
    // page's id. The screen no longer writes the body itself: the route merges into the stored row, so two
    // tabs cannot lose one of the two settings.
    expect(source).toContain('fetch("/api/store/settings"');
    expect(source).toContain("pageId,");
    expect(source).not.toContain('.from("landing_pages").update(');
  });
});
