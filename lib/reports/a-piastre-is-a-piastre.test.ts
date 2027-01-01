// القرش هو أصغر وحدة فلوس في المتجر، والملف والشاشة لازم يقولو نفس الرقم بالحرف.
//
// الجمع والطرح الخام في الجافاسكريبت بيطلع كسور: ٧٧٤.٥١ − ٧١٧.١٩ = ٥٧.٣١٩٩٩٩٩٩٩٩٩٩٩٣٦، و١٠ أوردرات
// بين ١٠٠ و١٠٠٠ جنيه طلعت ٦٧٣٢.٣٤٩٩٩٩٩٩٩٩٩٩. الشاشة بتقرّب بـ`netOfRefunds`، فبتقول ٥٧.٣٢ — وملف
// المبيعات وخانة «المرتجع» كانوا بيكتبوا الكسر بالحرف، وقاعدة البيانات بتقول ٦٧٣٢.٣٥.
import { describe, expect, it } from "vitest";
import { salesCsvCell, salesCsvCells } from "./sales-csv";
import { refundsByOrder } from "./sales-refunds";
import { collectedRevenue, netOfRefunds, refundedSum, type RevenueOrder } from "@/lib/cod/revenue";

const row = (over: Record<string, unknown> = {}) =>
  ({
    id: "o1",
    order_no: 1,
    name: "x",
    phone: "1",
    governorate: "القاهرة",
    status: "delivered",
    payment_status: "paid",
    total: 824.51,
    shipping: 50,
    cod_collected: 774.51,
    collected: 774.51,
    created_at: "2026-12-20T10:00:00Z",
    campaign_source: null,
    source: null,
    ...over,
  }) as never;

describe("القرش هو القرش", () => {
  it("خانة «الصافي» في ملف المبيعات بتطلع بقرشين، زي الشاشة", () => {
    // 774.51 − 717.19 = 57.319999999999936 في الجافاسكريبت
    const cells = salesCsvCells(row(), 717.19);
    expect(salesCsvCell(cells[10] as number)).toBe("57.32");
    expect(netOfRefunds(774.51, 717.19)).toBe(57.32);
  });

  it("مرتجعات الأوردر الواحد بتتجمع مقرّبة، وتساوي مجموع التقرير", () => {
    const rows = [
      { order_id: "o1", amount: 269.67 },
      { order_id: "o1", amount: 409.51 },
      { order_id: "o1", amount: 733.12 },
    ] as never;
    // الجمع الخام = 1412.3000000000002
    expect(refundsByOrder(rows).get("o1")).toBe(1412.3);
    expect(refundedSum(rows).value).toBe(1412.3);
  });

  it("مجموع المحصّل بيتقرّب، فاليوم اللي فيه ١٠ أوردرات بيطلع 6732.35 مش 6732.349999999999", () => {
    const amounts = [929.21, 169.07, 506.77, 872.7, 920.55, 906.1, 553.44, 482.19, 444.07, 948.25];
    const orders = amounts.map((amount, index) => ({
      id: `o${index}`,
      status: "delivered",
      total: amount,
      payment_status: "paid",
      collected: amount,
    })) as RevenueOrder[];
    expect(collectedRevenue(orders).value).toBe(6732.35);
  });
});
