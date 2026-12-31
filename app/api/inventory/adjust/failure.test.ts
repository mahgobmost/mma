import { describe, expect, it } from "vitest";
import { adjustFailure, belowZeroNumbers, functionReason } from "./failure";

// The floor message is the one a merchant actually hits: she types -3 on a product with 2 counted. The
// database refuses with both numbers, and the screen has to say them.
describe("adjustFailure", () => {
  it("reads the two numbers out of the floor refusal", () => {
    expect(belowZeroNumbers("stock_below_zero: 19 -> -980")).toEqual({ old: 19, next: -980 });
    expect(adjustFailure("P0001: stock_below_zero: 19 -> -980")).toEqual({
      code: "stock_below_zero",
      status: 409,
      message: "الستوك 19 ومش ممكن ينزل لـ-980.",
    });
  });

  it("answers each refusal with its own sentence, never with the raw code", () => {
    for (const [code, status] of [
      ["delta_required", 400],
      ["reason_not_allowed", 400],
      ["product_not_found", 404],
      ["variant_not_found", 404],
      ["workspace_mismatch", 404],
      ["not_allowed", 403],
    ] as const) {
      const answer = adjustFailure(`P0001: ${code}`);
      expect(answer.code).toBe(code);
      expect(answer.status).toBe(status);
      expect(answer.message).not.toContain(code);
      expect(answer.message.length).toBeGreaterThan(10);
    }
  });

  it("does not leak an unknown error's text", () => {
    const answer = adjustFailure("duplicate key value violates unique constraint stock_movements_pkey");
    expect(answer.code).toBe("adjust_failed");
    expect(answer.message).not.toContain("stock_movements");
  });
});

describe("functionReason", () => {
  it("sends the screen's own words to the function's names", () => {
    expect(functionReason("adjust")).toBe("adjustment");
    expect(functionReason("restock")).toBe("restock");
    expect(functionReason("return")).toBe("return");
  });

  it("refuses a reason the function does not know", () => {
    expect(functionReason("damaged")).toBeNull();
  });
});
