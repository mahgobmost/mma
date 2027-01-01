// على الحي: `/products/options` بيقول «تيشيرت · أسود · M — الرصيد ٤»، و`/reports/inventory` بيقول
// «قطع في المخزون ٠» و«قيمة المخزون: مفيش أصناف متتبَّعة». الاتنين مش صح مع بعض.
// السبب: التقرير كان بيقرا الخيارات **بالفلتر على المساحة**، وخيار من غير `workspace_id` كان بيتشال
// من القراية — فالمنتج يبان من غير خيارات ورصيده صفر. القراية بقت بالمنتج، والمنتج هو مصدر المساحة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stockLevels, unitKey } from "./levels";
import { costKey, costOf } from "@/lib/products/cost";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/reports/inventory/route.ts"), "utf8");

describe("التقرير بيعدّ الخيارات", () => {
  it("منتج ليه خيار متتبَّع برصيد ٤ = ٤ قطع", () => {
    const summary = stockLevels({ id: "p1", stock: null }, [{ id: "v1", label: "أسود · M", stock: 4 }]);
    expect(summary.movesFrom).toBe("variants");
    expect(summary.tracked).toBe(true);
    expect(summary.total).toBe(4);
  });

  it("ومنتج من غير خيارات بياخد رصيده هو", () => {
    expect(stockLevels({ id: "p2", stock: 7 }, []).total).toBe(7);
  });

  it("وخيار واحد من غير رصيد بيخلي الإجمالي مجهول، مش صفر", () => {
    const summary = stockLevels({ id: "p3", stock: null }, [
      { id: "v1", label: "أ", stock: 4 },
      { id: "v2", label: "ب", stock: null },
    ]);
    expect(summary.tracked).toBe(false);
    expect(summary.total).toBeNull();
  });

  it("والقراية في الراوت بالمنتج مش بالمساحة", () => {
    const read = route.slice(route.indexOf('from("store_variants")'));
    expect(read.slice(0, 260)).toContain('.in("product_id", slice)');
    expect(read.slice(0, 260)).not.toContain('.eq("workspace_id", workspaceId)');
  });
});

// `fill_stock_movement_product` (BEFORE INSERT على `stock_movements`) بيملا `product_id` من `variant_id`،
// فأي حركة على خيار بتبقى فيها العمودين مليانين. قراية الوحدة بالمنتج الأول بتنسب قطع الخيار للمنتج
// وتعدّها مرتين — فالمفتاح الخيار الأول، والمنتج بس لما مفيش خيار.
describe("الوحدة اللي اتحركت", () => {
  it("الخيار الأول حتى لو المنتج مليان من التريجر", () => {
    expect(unitKey({ product_id: "p1", variant_id: "v1" })).toBe("v1");
    expect(unitKey({ product_id: "p1", variant_id: null })).toBe("p1");
    expect(unitKey({ product_id: null, variant_id: "v1" })).toBe("v1");
    expect(unitKey({})).toBe("");
  });

  it("والتقرير بيمشي على نفس القاعدة", () => {
    const line = route.slice(route.indexOf("const variant = move.variant_id"));
    expect(line.slice(0, 400)).toContain('variant?.product_id ?? move.product_id');
    expect(line.slice(0, 400)).not.toContain("move.product_id ?? variant?.product_id");
  });
});

// «قطع في المخزون» مجموع اللي اتعدّ فعلًا: خيار محدش عدّه بيمنع الرقم الكامل، بس مش بيصفّر القطع اللي
// جانبها. الرقم اللي كان بيطلع «٠» على رف فيه ٤ قطع هو نفس العيب ده.
describe("القطع المعدودة", () => {
  it("خيار برصيد ٤ وخيار من غير رصيد = ٤ معدودة، والناقص بيتقال", () => {
    const summary = stockLevels({ id: "p3", stock: null }, [
      { id: "v1", label: "أسود · M", stock: 4 },
      { id: "v2", label: "أسود · L", stock: null },
    ]);
    expect(summary.counted).toBe(4);
    expect(summary.total).toBeNull();
    expect(summary.uncounted).toBe(1);
  });

  it("منتج من غير خيارات ورصيده ٧ = ٧ معدودة", () => {
    const summary = stockLevels({ id: "p2", stock: 7 }, []);
    expect(summary.counted).toBe(7);
    expect(summary.uncounted).toBe(0);
  });

  it("والتقرير بيجمع المعدود مش الكامل", () => {
    expect(route).toContain("countedRows.reduce((sum, row) => sum + (row.counted ?? 0), 0)");
    expect(route).toContain("uncountedOptions");
  });
});

// القيمة بتتجمّع على الوحدات اللي **اتعدّت**: خيار برصيد ٤ وتكلفة ٧٧ = ٣٠٨، حتى لو فيه خيار تاني محدش
// عدّه جانب الخيار ده. الربط لازم يكون بنفس صيغة المفتاح اللي الخريطة بتتكتب بيها.
describe("قيمة الرف", () => {
  it("خريطة فيها `variant:<id>` بتطلع stock × cost", () => {
    const map = new Map([[costKey("p1", "v1"), 77]]);
    const unit = costOf(map, { id: "p1", cost: null }, { id: "v1", cost: 30 });
    expect(unit).toBe(77);
    expect(4 * (unit as number)).toBe(308);
  });

  it("والتقرير بيجمّع القيمة على المعدود مش على الكامل", () => {
    expect(route).toContain("stockValue(countedRows.map(");
  });
});

// «محسوبة على ١ صنف من ٠»: المقام كان `tracked` (المعدود بالكامل) والبسط `valuedProducts` — رقمين من
// حسابين مختلفين تحت بعض. الجملة بقت تقول المقيّم بس، واللي مش مسجّل ليه سطره فوق.
describe("جملة تغطية القيمة", () => {
  it("مفيش مقام من رقم تاني", () => {
    const page = readFileSync(join(process.cwd(), "app/reports/inventory/page.tsx"), "utf8");
    expect(page).toContain("صنف مقيّم");
    expect(page).not.toContain("} صنف من {totals.tracked");
  });
});
