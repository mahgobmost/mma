// The value was in the database and the shop never showed it.
//
// Measured on the live build: «مدة الاسترجاع» 14 saved, survived a reload on the settings screen, and the
// storefront's announcement bar said nothing about returns. The screen saves on the page id it holds; the
// storefront renders the newest page with that slug. Two rows under one slug and the two are not the same
// row — the merchant set a value nobody could see.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/store/settings/route.ts"), "utf8");

describe("إعدادات المتجر بتتكتب على الصف اللي الستور بيعرضه", () => {
  it("الصف بيتحدد من الـslug بأحدث created_at، زي قراية الستور", () => {
    expect(route).toContain('.eq("body->>slug", slug)');
    expect(route).toContain('.order("created_at", { ascending: false })');
  });

  it("الكتابة بتروح على صف الستور، مش على الصف اللي الشاشة بعتته", () => {
    const target = route.indexOf("target = storefrontPageId");
    const write = route.indexOf('rpc("save_store_options", { p_page: target');
    expect(target).toBeGreaterThan(-1);
    expect(write).toBeGreaterThan(target);
    expect(route).not.toContain('p_page: pageId');
  });

  it("الرد بيسمّي الصفين عشان التكرار مايختفيش تاني", () => {
    expect(route).toContain("requestedPageId");
    expect(route).toContain("storefrontPageId");
    expect(route).toContain("sameRow");
  });
});
