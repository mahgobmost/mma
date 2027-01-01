// الحارس: تقرير الأرباح بيطلب عمود العمولة اللي على الجدول فعلًا (`fee`)، مش اسم الشاشة (`cod_fee`).
//
// العطل اللي بيحرسه: الطلب كان فيه `cod_fee`، والجدول مالوش العمود ده — فرد 400
// «column landing_orders.cod_fee does not exist» والتقرير كله واقف. الحارس بيشغّل اللي الراوت بيبنيه.
import { describe, expect, it } from "vitest";
import { COLLECTION_FEE_ALIAS, COLLECTION_FEE_COLUMN, orderColumns } from "./order-columns";

describe("orderColumns", () => {
  it("asks for the column the table has, and keeps the screen's name as the alias", () => {
    expect(COLLECTION_FEE_COLUMN).toBe("fee");
    const columns = orderColumns(true).split(",");
    expect(columns).toContain(`${COLLECTION_FEE_ALIAS}:${COLLECTION_FEE_COLUMN}`);
    expect(columns).not.toContain("cod_fee");
  });

  it("adds shipping_cost only when the database has it", () => {
    expect(orderColumns(true).split(",")).toContain("shipping_cost");
    expect(orderColumns(false).split(",")).not.toContain("shipping_cost");
  });

  it("still reads the fields the report cannot work without", () => {
    const columns = orderColumns(false).split(",");
    for (const needed of ["id", "status", "total", "cod_collected", "shipping", "created_at"]) expect(columns).toContain(needed);
  });
});
