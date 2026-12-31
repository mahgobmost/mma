// Shipping is edited for a shop, not for whichever page the read happened to return first.
//
// The screen took the newest page that carried rates and fell back to `pages[0]` — a page with no slug
// included — and wrote the rates there without ever saying which shop it was editing. In an account with
// two shops, one of them was edited and the other kept its old numbers, and the merchant had no way to see
// which one she was looking at. The pixel card had the same defect and was fixed the same way: the shop is
// chosen explicitly when there is a choice, automatic when there is only one, and never guessed.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pickStore, type StoreRow } from "./store-options";

const page = readFileSync(join(process.cwd(), "app/shipping/page.tsx"), "utf8");

const shops: StoreRow[] = [
  { id: "shop-1", slug: "first", body: { slug: "first", options: { shipping: { القاهرة: 50 } } } },
  { id: "shop-2", slug: "second", body: { slug: "second", options: { shipping: { القاهرة: 80 } } } },
];

describe("الشحن لكل متجر", () => {
  it("الشاشة بتختار المتجر بـpickStore بدل «أول صفحة فيها أسعار»", () => {
    expect(page).toContain("pickStore(");
    // The two lines that guessed: one page for the whole account, then whichever page came back first.
    expect(page).not.toContain("withRates");
    expect(page).not.toContain("pages[0]");
    // Only a page a customer can reach is a shop: the read filters on the slug.
    expect(page).toContain('not("body->>slug", "is", null)');
  });

  it("أكتر من متجر: قايمة اختيار، ومفيش اختيار يعني سؤال مش كتابة", () => {
    expect(page).toContain("stores.length > 1");
    expect(page).toContain("setChosenId(value || null)");
    const pick = pickStore(shops, null);
    expect(pick.ok).toBe(false);
    if (!pick.ok) expect(pick.code).toBe("choose_store");
  });

  it("الحفظ بيرفض قبل ما يبعت أي طلب لما مفيش متجر مختار", () => {
    const save = page.slice(page.indexOf("const save = async () => {"));
    const guard = save.indexOf("pickStore(stores, chosenId)");
    const send = save.indexOf('fetch("/api/store/shipping"');
    expect(guard).toBeGreaterThan(-1);
    expect(send).toBeGreaterThan(-1);
    // The refusal comes first: no request leaves the screen before the shop is known.
    expect(guard).toBeLessThan(send);
    expect(save.slice(guard, send)).toContain("return;");
  });

  it("الطلب بيروح على الصفحة المختارة، مش على صفحة متخمّنة", () => {
    expect(page).toContain("pageId: page.id");
    const pick = pickStore(shops, "shop-2");
    expect(pick.ok).toBe(true);
    if (pick.ok) expect(pick.row.id).toBe("shop-2");
  });

  it("مفيش متجر منشور: رسالة بتقول اعملي متجر، مش شاشة فاضية", () => {
    expect(page).toContain("مفيش متجر منشور لسه");
    const pick = pickStore([], null);
    expect(pick.ok).toBe(false);
    if (!pick.ok) expect(pick.code).toBe("no_store");
  });
});
