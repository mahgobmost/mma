import { describe, expect, it } from "vitest";
import { roundMoney } from "./round";

/** The expression every call site carried before the unification. It is the reference, not the goal. */
const legacy = (value: number): number => Math.round(value * 100) / 100;

describe("roundMoney", () => {
  it("keeps the piastres and drops what is past them", () => {
    expect(roundMoney(620.834)).toBe(620.83);
    expect(roundMoney(620.835)).toBe(620.84);
    expect(roundMoney(1300)).toBe(1300);
  });

  it("rounds a floating-point total back to the number the customer was quoted", () => {
    // 0.1 + 0.2 is 0.30000000000000004, and a total that reads 0.30000000000000004 in a report is a
    // total nobody trusts. This is the whole reason the function exists.
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    // 1.005 is stored a hair below itself, so it rounds down. That is the arithmetic every call site
    // already had; this function moved it, it did not change it.
    expect(roundMoney(1.005)).toBe(1);
  });

  it("rounds negatives the same way, so a refund and a charge cannot disagree", () => {
    expect(roundMoney(-620.834)).toBe(-620.83);
    expect(roundMoney(-0.1 - 0.2)).toBe(-0.3);
  });

  // The unification moved the rounding; it must not have changed a single piastre. Every case below is
  // compared against the exact expression the old copies ran, so an edit that changes one total in one
  // direction fails here instead of in a merchant's books. The edge cases are the ones where the two
  // would drift if anyone "fixed" the arithmetic: half a piastre, a value stored just under a half, a
  // full discount down to zero, and negatives.
  it("gives the same number as the old expression on every edge case", () => {
    const cases = [
      0, // a 100% discount lands here
      0.004, // below half a piastre
      0.005, // exactly half a piastre, stored just under it
      0.015,
      1.005,
      2.675,
      0.1 + 0.2,
      299.5 * 3, // the cart line that moved 1.50 when the unit was rounded first
      620.835,
      1299.995,
      1300,
      1_000_000_000.005,
      -0.005,
      -1.005,
      -620.835,
      -0.1 - 0.2,
    ];
    for (const value of cases) {
      expect({ value, rounded: roundMoney(value) }).toEqual({ value, rounded: legacy(value) });
    }
  });

  it("gives the same number as the old expression on a thousand mixed amounts", () => {
    // Deterministic on purpose: a failure names the same number on every machine and every run.
    let seed = 20260101;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 1000; i += 1) {
      const amount = Math.round((next() - 0.5) * 2_000_000) / 100;
      expect({ amount, rounded: roundMoney(amount) }).toEqual({ amount, rounded: legacy(amount) });
    }
  });
});
