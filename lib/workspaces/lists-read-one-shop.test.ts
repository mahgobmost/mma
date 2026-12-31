// القوايم اللي بتجمع المتاجر.
//
// `landing_orders` و`store_products` و`purchase_orders` صفوف لكل مساحة. القراءة من غير فلتر مساحة
// بترجّع كل اللي الحساب يقدر يقراه: حساب فيه متجرين بيعمل سلّم أسعار من أوردرات وأسعار الاتنين،
// وقايمة مشتريات فيها أوردرات بتتصرف في المتجر التاني، ومجموعات فيها منتجات مش بتاعتها.
//
// و`purchases` كان بيكتب بـ«أول صف عضوية» — يعني مع متجرين الأوردر بيتكتب في المساحة التانية
// والقايمة (اللي بقت مقيّدة بالمساحة المفتوحة) كانت هتخليه يختفي بعد الحفظ.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const decisions = readFileSync("app/decisions/page.tsx", "utf8");
const purchases = readFileSync("app/purchases/page.tsx", "utf8");
const collections = readFileSync("app/collections/page.tsx", "utf8");

describe("سلّم الأسعار", () => {
  it("بيقرا أوردرات المساحة المفتوحة", () => {
    expect(decisions).toMatch(/from\("landing_orders"\)[\s\S]{0,160}eq\("workspace_id", shopId\)/);
  });

  it("وبيقرا أسعار نفس المساحة", () => {
    expect(decisions).toMatch(/from\("store_products"\)[\s\S]{0,160}eq\("workspace_id", shopId\)/);
  });
});

describe("المشتريات", () => {
  it("القايمة من المساحة المفتوحة", () => {
    expect(purchases).toMatch(/from\("purchase_orders"\)[\s\S]{0,260}eq\("workspace_id", shopId\)/);
    expect(purchases).toMatch(/from\("store_products"\)[\s\S]{0,200}eq\("workspace_id", shopId\)/);
  });

  it("والكتابة في نفس المساحة اللي بتتقري، مش «أول صف عضوية»", () => {
    expect(purchases).not.toMatch(/from\("memberships"\)\.select\("workspace_id"\)\.limit\(1\)/);
    expect(purchases).toMatch(/insert\(\{ workspace_id: workspaceId,/);
  });
});

describe("المجموعات", () => {
  it("منتجات المساحة المفتوحة بس", () => {
    expect(collections).toMatch(/from\("store_products"\)[\s\S]{0,200}eq\("workspace_id", shop\.id \?\? ""\)/);
  });
});
