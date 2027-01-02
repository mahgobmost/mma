// ملف المبيعات: أوردر له مرتجع مردود **من غير مبلغ** — عمود الصافي بتاعه فاضي، مش المحصّل.
//
// العطل: `refundsByOrder` بيتخطى الصف اللي مبلغه فاضي، فالخريطة مابتعرّفش الأوردر، والملف كان بيقرا
// `get(id) ?? null` ويعتبرها «مفيش مرتجع»، ويكتب الصافي = المحصّل — رقم أعلى من الحقيقة بسطر واحد في
// نص الملف، من غير أي علامة. الشاشة كانت بتعدّهم (`refundUnmeasured`)؛ الملف ماكانش.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadSalesRefunds, refundUnknownOrders, type RefundRead, type RefundReader } from "./sales-refunds";
import { salesCsvCells } from "./sales-csv";

const row = {
  created_at: "2027-01-01T10:00:00Z",
  order_no: "A-1",
  name: "عميل",
  phone: "01000000000",
  governorate: "الجيزة",
  status: "delivered",
  payment_status: "paid",
  total: 1000,
  cod_collected: 1000,
  shipping: 50,
  campaign_source: "حملة",
  source: "حملة",
};

function reader(rows: RefundRead[]): RefundReader {
  const chain = {
    eq: () => chain,
    neq: () => chain,
    gte: () => chain,
    lt: () => chain,
    in: () => chain,
    then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(resolve),
  };
  return { from: () => ({ select: () => chain }) } as unknown as RefundReader;
}

describe("مرتجع من غير مبلغ: صفيه في الملف مش صفر", () => {
  it("بيتعدّ في `unknownOrders` مش في خريطة المبالغ", () => {
    const rows: RefundRead[] = [
      { order_id: "o1", amount: null },
      { order_id: "o2", amount: 400 },
    ];
    const unknown = refundUnknownOrders(rows);
    expect([...unknown]).toEqual(["o1"]);
  });

  it("القراية بتقول الأوردر المجهول جنب المبالغ المعروفة", async () => {
    const read = await loadSalesRefunds(
      reader([
        { order_id: "o1", amount: null },
        { order_id: "o2", amount: 400 },
      ]),
      "ws",
      new Date("2026-12-04T00:00:00Z"),
      new Date("2027-01-03T00:00:00Z"),
    );
    expect(read.error).toBeNull();
    expect(read.byOrder.get("o2")).toBe(400);
    expect(read.byOrder.has("o1")).toBe(false);
    expect(read.unknownOrders.has("o1")).toBe(true);
  });

  it("الصافي في الخانة فاضي، والمحصّل زي ما هو", () => {
    const cells = salesCsvCells(row as never, null, true);
    expect(cells[8]).toBe(1000);
    expect(cells[9]).toBe("");
    expect(cells[10]).toBe("");
  });

  it("الراوت والمهمة بيبعتوا العلم لكل صف", () => {
    const route = readFileSync(join(process.cwd(), "app/api/reports/sales/route.ts"), "utf8");
    expect(route).toContain("refundError !== null || refundUnknown.has(row.id)");
    const tick = readFileSync(join(process.cwd(), "app/api/jobs/tick/route.ts"), "utf8");
    expect(tick).toContain("refunds.unknownOrders.has(row.id)");
  });
});
