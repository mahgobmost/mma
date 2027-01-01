// الحارس: البصمة اللي بتشغّل تحديث اللوحة لازم تحس بالتعديل والتحصيل، مش بوصول أوردر جديد بس.
import { describe, expect, it } from "vitest";
import { boardSignature } from "./board-signature";

const row = { id: "o1", status: "delivered", payment_status: "unpaid", total: 414, cod_collected: null };

describe("the dashboard's numbers move when the order moves", () => {
  it("same order, same numbers: no refresh", () => {
    expect(boardSignature([{ ...row }])).toBe(boardSignature([{ ...row }]));
  });

  it("a quantity edit changes the total: the board refreshes", () => {
    expect(boardSignature([{ ...row, total: 763 }])).not.toBe(boardSignature([{ ...row }]));
  });

  it("recording the collection changes the payment state: the board refreshes", () => {
    const collected = { ...row, payment_status: "paid", cod_collected: 763 };
    expect(boardSignature([collected])).not.toBe(boardSignature([{ ...row }]));
  });

  it("a new order arriving changes it too", () => {
    expect(boardSignature([{ ...row }, { ...row, id: "o2" }])).not.toBe(boardSignature([{ ...row }]));
  });

  it("the signature carries every number the board prints, not the id alone", () => {
    const shape = boardSignature([{ ...row }]);
    expect(shape).toContain("delivered");
    expect(shape).toContain("unpaid");
    expect(shape).toContain("414");
  });
});
