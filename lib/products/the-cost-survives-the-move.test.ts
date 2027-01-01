// التكلفة بتنتقل من عمود على المنتج/الخيار لجدول `product_costs`. لو الشاشات حوّلت للجدول في شحنة واحدة
// قبل ما الجدول يتملى، كل صنف يقول «مفيش تكلفة» — رقم غلط على شاشة فلوس. فالقاعدة: الجدول الأول،
// والعمود القديم احتياطي، والناقص `null` مش صفر.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { costKey, costMap, costOf } from "./cost";

const root = process.cwd();

function reader(rows: unknown[] | null, error: { message: string } | null = null) {
  const seen: string[] = [];
  return {
    seen,
    from(table: string) {
      return {
        select(columns: string) {
          seen.push(`${table}:${columns}`);
          const chain = {
            eq: () => chain,
            limit: () => chain,
            range: () => chain,
            then: (resolve: (v: unknown) => unknown) =>
              Promise.resolve({ data: error ? null : rows, error }).then(resolve),
          };
          return chain;
        },
      };
    },
  };
}

describe("التكلفة بعد النقل", () => {
  it("بتتقرا من `product_costs` الأول", async () => {
    const sb = reader([{ product_id: "p1", variant_id: null, cost: 180 }, { product_id: "p1", variant_id: "v1", cost: 200 }]);
    const map = await costMap(sb as never, "ws");
    expect(map.get(costKey("p1"))).toBe(180);
    expect(map.get(costKey("p1", "v1"))).toBe(200);
    expect(sb.seen[0]).toContain("product_costs");
  });

  it("والعمود اللي بيقروا اسمه `cost` بس — محاولة `unit_cost` كانت ٤٠٠ وبطّلت التكلفة كلها", async () => {
    const sb = reader([{ product_id: "p1", variant_id: null, cost: 95 }]);
    expect((await costMap(sb as never, "ws")).get(costKey("p1"))).toBe(95);
    expect(sb.seen.length).toBe(1);
    expect(sb.seen[0]).toBe("product_costs:product_id,variant_id,cost");
  });

  it("الجدول لسه ماجاش = خريطة فاضية، والعمود القديم هو اللي بيجاوب", async () => {
    const map = await costMap(reader(null, { message: "relation product_costs does not exist" }) as never, "ws");
    expect(map.size).toBe(0);
    expect(costOf(map, { id: "p1", cost: 120 }, null)).toBe(120);
  });

  it("الخيار بيفوز على منتجه، والجدول بيفوز على العمود", () => {
    const map = new Map([[costKey("p1", "v1"), 300], [costKey("p1"), 100]]);
    expect(costOf(map, { id: "p1", cost: 50 }, { id: "v1", cost: 60 })).toBe(300);
    expect(costOf(map, { id: "p1", cost: 50 }, null)).toBe(100);
    expect(costOf(new Map(), { id: "p1", cost: 50 }, { id: "v1", cost: 60 })).toBe(60);
  });

  it("الناقص `null` مش صفر", () => {
    expect(costOf(new Map(), { id: "p1", cost: null }, { id: "v1", cost: null })).toBeNull();
  });

  it("الشاشتين بيقروا بالقراية المزدوجة", () => {
    for (const file of ["app/api/reports/inventory/route.ts", "app/products/options/page.tsx"]) {
      const text = readFileSync(join(root, file), "utf8");
      expect(text).toContain("costMap(");
      expect(text).toContain("costOf(");
    }
  });
});

// الصف اللي بيتكتب فعلًا على الخيار: `product_id = null` و`variant_id` بس. الشرط القديم كان بيرمي أي
// صف من غير `product_id`، فتكلفة الخيار تختفي والشاشة تقع على العمود القديم.
describe("صف الخيار من غير منتج", () => {
  it("بيوصل للخريطة بمفتاح الخيار", async () => {
    const sb = reader([{ product_id: null, variant_id: "v1", cost: 77 }]);
    const map = await costMap(sb as never, "ws");
    expect(map.get(costKey("p1", "v1"))).toBe(77);
    expect(map.size).toBe(1);
  });

  it("والخيار بياخد تكلفته في التقرير والخيارات", async () => {
    const map = new Map([[costKey("p1", "v1"), 77]]);
    expect(costOf(map, { id: "p1", cost: null }, { id: "v1", cost: 30 })).toBe(77);
    expect(4 * (costOf(map, { id: "p1", cost: null }, { id: "v1", cost: 30 }) as number)).toBe(308);
  });

  it("وصف من غير أي مفتاح بيتشال", async () => {
    const sb = reader([{ product_id: null, variant_id: null, cost: 50 }, { product_id: "", variant_id: null, cost: 60 }]);
    expect((await costMap(sb as never, "ws")).size).toBe(0);
  });
});

// القراية بقت بلا فلتر مساحة، فاللي بيمنع تسريب صف من متجر تاني هو إن الخريطة مفاتيحها **معرّفات الصنف
// نفسه** (uuid فريد على مستوى القاعدة) — مش `product_id` مشترك. الجارد بيثبت إن مفيش دمج ولا overwrite
// بين صفوف مختلفة، وإن الصفوف من غير مفتاح بتتشال.
describe("مفاتيح التكلفة معرّفات مش مساحات", () => {
  it("صفين لنفس المنتج بخيارين مختلفين بيفضلوا صفين", async () => {
    const sb = reader([
      { product_id: null, variant_id: "v1", cost: 77 },
      { product_id: null, variant_id: "v2", cost: 90 },
      { product_id: "p1", variant_id: null, cost: 50 },
    ]);
    const map = await costMap(sb as never, "ws");
    expect(map.get(costKey("p1", "v1"))).toBe(77);
    expect(map.get(costKey("p1", "v2"))).toBe(90);
    expect(map.get(costKey("p1"))).toBe(50);
    expect(map.size).toBe(3);
  });

  it("وصنف مش في الخريطة بيرجع لتكلفته هو، مش لتكلفة حد تاني", async () => {
    const map = new Map([[costKey("p1", "v1"), 77]]);
    expect(costOf(map, { id: "p2", cost: null }, { id: "v9", cost: null })).toBeNull();
  });
});
