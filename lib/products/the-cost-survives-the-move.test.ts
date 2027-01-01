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

  it("لو اسم العمود `unit_cost` بجرّبه", async () => {
    const first = reader(null, { message: "column cost does not exist" });
    // الأول بيرفض، فالثاني بيرد.
    const sb = {
      seen: [] as string[],
      from(table: string) {
        return {
          select(columns: string) {
            sb.seen.push(columns);
            const isSecond = sb.seen.length > 1;
            const chain = {
              eq: () => chain,
              limit: () => chain,
              range: () => chain,
              then: (resolve: (v: unknown) => unknown) =>
                Promise.resolve(isSecond ? { data: [{ product_id: "p1", variant_id: null, unit_cost: 95 }], error: null } : { data: null, error: { message: "no column" } }).then(resolve),
            };
            return chain;
          },
        };
      },
    };
    expect((await costMap(first as never, "ws")).size).toBe(0);
    expect((await costMap(sb as never, "ws")).get(costKey("p1"))).toBe(95);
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
