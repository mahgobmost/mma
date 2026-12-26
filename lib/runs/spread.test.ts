import { describe, expect, it } from "vitest";
import { isUnstable, median, spread } from "./spread";

describe("a score over several runs", () => {
  it("takes the middle of three, not the average", () => {
    expect(median([40, 100, 61])).toBe(61);
    expect(median([40, 61, 100])).toBe(61);
  });

  it("averages the two middles when the count is even", () => {
    expect(median([40, 60, 80, 100])).toBe(70);
  });

  it("reports the range beside the median", () => {
    const s = spread([40, 100, 61]);
    expect(s).toEqual({ median: 61, min: 40, max: 100, runs: 3 });
  });

  it("says nothing when there is nothing to say", () => {
    expect(spread([])).toBeNull();
    expect(median([])).toBeNull();
  });

  it("calls a spread wider than the limit unstable, and a narrow one stable", () => {
    expect(isUnstable([40, 100, 61])).toBe(true);
    expect(isUnstable([76, 78, 77])).toBe(false);
  });

  it("never calls one run unstable: a single sample has no spread", () => {
    expect(isUnstable([40])).toBe(false);
  });
});
