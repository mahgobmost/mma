// «مش معروف» كان بيبقى صفر في ثلاث شاشات بيفتحها التاجر على الفلوس، وكل واحدة فيهم رقم بيتاخد عليه قرار.
//
// تقرير المبيعات كان بيحط إجمالي الأوردر المجهول صفرًا في صف اليوم والمحافظة والمصدر والمنتج، فاليوم اللي
// فيه أوردر بإجمالي مش مسجّل كان بيقرا كأنه يوم مكتمل. المخزون كان بيعدّ المستوى المجهول صفر قطعة. والسلة
// كانت بتحسب المنتج اللي مش متسعّر ببلاش، فالإجمالي اللي العميل بيشوفه والبكسل اللي المنصة بتتعلم منه
// الاتنين بيقلّوا بيه.
//
// القاعدة واحدة في التلاتة: الرقم المجهول مايتحسبش، والأوردر اللي الرقم مش مغطيه بيتعد ويقول كام هو.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("الناقص بيتعد، مش بيتحول صفر", () => {
  it("تقرير المبيعات: صفوف اليوم والمحافظة والمصدر والمنتج بتعد الأوردر اللي إجماليه مش مسجّل", () => {
    const route = read("app/api/reports/sales/route.ts");
    // الصفر الصامت اللي كان بيضيفه على كل صف.
    expect(route).not.toContain("row.total === null ? 0 : Number(row.total)");
    expect(route).toContain("unpriced += 1");
    expect(route).toContain("unpriced: 0");
  });

  it("المخزون: مجموع القطع بيتخطى المستوى المجهول وبيعدّه", () => {
    const inventory = read("app/inventory/page.tsx");
    expect(inventory).not.toContain("(row.total ?? 0)");
    expect(inventory).toContain("piecesUnknown");
    expect(inventory).toContain("منتج مجموعهم مش مسجّل");
  });

  it("السلة: سطر مش متسعّر بيمنع الإجمالي، والبكسل بيروح من غير قيمة", () => {
    const cart = read("components/store/cart-client.tsx");
    expect(cart).not.toContain("shownPrice(item.row) ?? 0");
    expect(cart).toContain("unpricedLines");
    // البيكسل بياخد عملة الفلوس اللي بتتدفع فعلاً (`charged`)، مش عملة العرض اللي الزائر بدّل لها.
    expect(cart).toContain("cartValue === null ? { num_items: count, currency: charged }");
    // والعميل مايشوفش «0 ج.م» على سطر سعره مش مسجّل.
    expect(cart).toContain("السعر مش مسجّل");
  });
});
