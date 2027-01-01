// مفيش شاشة واحدة كانت بتكتب التكلفة. الجدول `product_costs` اتكتب من برّه، والشاشات بتقراه — فالتاجر
// اللي بيغيّر تكلفة صنف مكانش عنده مكان يكتب فيه.
//
// والقاعدة اللي الجارد بيمسكها: الصف بمفتاح واحد. تكلفة الخيار بتتكتب بـ`variant_id` و`product_id = null`،
// وتكلفة المنتج بـ`product_id` و`variant_id = null`. الاتنين مع بعض = صفين لتكلفة واحدة، ورقمين لنفس الصنف.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const route = readFileSync(join(process.cwd(), "app/api/products/cost/route.ts"), "utf8");

describe("كتابة التكلفة", () => {
  it("بتروح لـ`product_costs` مش لعمود على المنتج أو الخيار", () => {
    expect(route).toContain('.from("product_costs")');
    expect(route).not.toMatch(/from\("store_products"\)[\s\S]{0,80}\.update\(/);
    expect(route).not.toMatch(/from\("store_variants"\)[\s\S]{0,80}\.update\(/);
  });

  it("صف الخيار بيتكتب بمفتاح واحد: `product_id` فاضي", () => {
    expect(route).toContain("product_id: variantId ? null : productId");
    expect(route).toContain("variant_id: variantId ?? null");
  });

  it("كل كتابة بتتأكد من الصف اللي رجع — `select` على update وinsert وdelete", () => {
    expect(route.match(/\.select\("id,cost"\)/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(route).toContain('.select("id")');
    expect(route).toContain("cost_not_saved");
  });

  it("فاضية = مش متتبَّعة: بتتشال من الجدول، مش بتتكتب صفر", () => {
    expect(route).toContain(".delete()");
    expect(route).toContain("removed: true");
    expect(route).not.toContain("cost: parsed ?? 0");
  });

  it("والكتابة للمحرر بس", () => {
    expect(route).toContain("editorWorkspaceIds");
    expect(route).toContain("not_editor");
  });
});
