import { describe, expect, it } from "vitest";
import { reviewDateLine, reviewName, reviewProblems, reviewSummary, type ReviewRow } from "./reviews";

const row = (rating: number, id = String(rating)): ReviewRow => ({ id, rating, body: null, customer_name: "محمد م.", created_at: "2026-12-01T10:00:00Z" });

describe("reviewSummary", () => {
  it("has no average when nothing was rated — not zero", () => {
    const summary = reviewSummary([]);
    expect(summary.count).toBe(0);
    expect(summary.average).toBeNull();
    expect(summary.stars.map((star) => star.count)).toEqual([0, 0, 0, 0, 0]);
  });

  it("averages the rows that exist, to one decimal", () => {
    const summary = reviewSummary([row(5), row(4), row(4)]);
    expect(summary.count).toBe(3);
    expect(summary.average).toBe(4.3);
    expect(summary.stars[0]).toEqual({ rating: 5, count: 1 });
    expect(summary.stars[1]).toEqual({ rating: 4, count: 2 });
  });

  it("ignores a rating outside 1..5 instead of counting it", () => {
    expect(reviewSummary([row(5), row(0), row(9)]).count).toBe(1);
  });
});

describe("reviewName", () => {
  it("signs with the first name and an initial", () => {
    expect(reviewName("محمد أحمد علي")).toBe("محمد أ.");
    expect(reviewName("سارة")).toBe("سارة");
    expect(reviewName("   ")).toBe("عميل");
  });
});

describe("reviewProblems", () => {
  const ok = { rating: 4, body: "خامة حلوة", orderNo: "1042", phone: "01012345678" };

  it("accepts a review with an order number and a phone", () => {
    expect(reviewProblems(ok)).toEqual([]);
  });

  it("refuses a rating with no stars", () => {
    expect(reviewProblems({ ...ok, rating: 0 }).length).toBe(1);
  });

  it("refuses a review with no order number — the rating has to belong to an order", () => {
    expect(reviewProblems({ ...ok, orderNo: " " })).toContain("رقم الأوردر مطلوب عشان نتأكد إنك اشتريت.");
  });

  it("refuses a phone that is not an Egyptian mobile", () => {
    expect(reviewProblems({ ...ok, phone: "12345" }).length).toBe(1);
  });
});

describe("reviewDateLine", () => {
  it("says nothing for a date it cannot read", () => {
    expect(reviewDateLine("not-a-date")).toBe("");
  });
});
