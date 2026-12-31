import { describe, expect, it } from "vitest";
import { movementReason } from "./reasons";

// The eight the function accepts (`0172`) plus the three older names written before it existed. The
// live check found `sale` and `cancelled` printed raw in the middle of an Arabic row, because two
// screens each translated six of these and neither translated all of them.
describe("a stock movement's name", () => {
  const ACCEPTED = ["sale", "oversold", "return", "restock", "cancelled", "returned", "adjustment", "correction"];
  const OLDER = ["order", "cancel", "adjust"];

  it("has an Arabic word for every reason the database accepts", () => {
    for (const reason of [...ACCEPTED, ...OLDER]) {
      const label = movementReason(reason);
      expect(label, reason).not.toBe(reason);
      expect(label, reason).toMatch(/[\u0600-\u06FF]/);
    }
  });

  it("never prints the code, whatever it is", () => {
    expect(movementReason("something_new")).toBe("حركة مخزون");
    expect(movementReason(null)).toBe("حركة مخزون");
    expect(movementReason("")).toBe("حركة مخزون");
  });

  it("reads the code whatever its case and spacing", () => {
    expect(movementReason(" SALE ")).toBe("بيع");
    expect(movementReason("Cancelled")).toBe("إلغاء أوردر");
  });
});
