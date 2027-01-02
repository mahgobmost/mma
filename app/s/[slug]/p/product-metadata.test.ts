// صفحة المنتج لازم تطلع بوسوم مشاركة سليمة + `og:type=product`.
//
// العيب اللي التست ده بيقفله: تمرير `product` في `openGraph.type` (ولو بتحويل نوع) خلّى Next يرفض كائن
// الـmetadata كله، والصفحة على الحي طلعت **بلا `title` وبلا أي وسم مشاركة**. القيمة الصح في Open Graph
// مابقتش عذر لكسر الصفحة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const page = readFileSync(join(root, "app/s/[slug]/p/[id]/page.tsx"), "utf8");

describe("metadata صفحة المنتج", () => {
  it("مفيش نوع مش معروف في openGraph — ده اللي كان بيكسر كل الوسوم", () => {
    expect(page).not.toContain('type: "product" as unknown');
    // النوع بيتشال من الكائن **قبل** ما Next يقراه — مش بتحويل نوع (التحويل كان بيكسر الوسوم كلها).
    expect(page).toContain("delete shareOpenGraph.type;");
  });

  it("وسم og:type=product بيتكتب في الصفحة نفسها", () => {
    expect(page).toContain('<meta property="og:type" content="product" />');
  });

  it("وسوم المشاركة موروثة من المتجر مش مبنية من الأول", () => {
    expect(page).toContain("...share,");
    expect(page).toContain("openGraph: { ...shareOpenGraph, title: withBrand(name || null, meta.brand) }");
  });
});
