// الحارس: «خلص المخزون» رفض مفهوم (409)، مش خطأ سيستم (500) ولا «جرّب تاني».
//
// `0340` بيخصم المخزون ذرّيًا في تريجر BEFORE INSERT ويرمي `sold_out` لو مفيش رصيد. لو الراوت ترجمها
// لـ500، الزائر يشوف «السيستم مش قادر» وهو عايز يقلّل الكمية بس.
import { describe, expect, it } from "vitest";
import { placeFailure } from "./place";

describe("sold_out", () => {
  it("P0001 + sold_out → 409 برسالة كمية", () => {
    const failure = placeFailure({ data: null, error: { code: "P0001", message: "sold_out" } });
    expect(failure?.status).toBe(409);
    expect(failure?.code).toBe("sold_out");
    expect(failure?.message).toContain("خلصت");
  });

  it("رسالة فيها sold_out بالتفصيل برضه بتتلقط", () => {
    const failure = placeFailure({ data: null, error: { code: "P0001", message: "sold_out: variant 12 has 0 left" } });
    expect(failure?.status).toBe(409);
  });

  it("خطأ قاعدة تاني لسه سيستم مش 409", () => {
    const failure = placeFailure({ data: null, error: { code: "40001", message: "deadlock detected" } });
    expect(failure?.status).not.toBe(409);
  });
});
