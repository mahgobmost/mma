import { describe, expect, it } from "vitest";
import { refundProblem, refundState, refundStatusAfter } from "./refunds";

const collected = refundState({ total: 500, codCollected: 500, paidAt: null, refundedTotal: 0 });

describe("what can still be refunded", () => {
  it("is what was collected minus what was already refunded", () => {
    expect(refundState({ total: 500, codCollected: 500, paidAt: null, refundedTotal: 200 }).remaining).toBe(300);
  });
  it("is zero on an order nobody collected for", () => {
    expect(refundState({ total: 500, codCollected: null, paidAt: null, refundedTotal: 0 })).toEqual({ paid: 0, refunded: 0, remaining: 0 });
  });
  it("never goes below zero, even if the rows disagree", () => {
    expect(refundState({ total: 100, codCollected: 100, paidAt: null, refundedTotal: 150 }).remaining).toBe(0);
  });
});

describe("the four refusals, each with its own sentence", () => {
  it("refuses an uncollected order", () => {
    const state = refundState({ total: 500, codCollected: null, paidAt: null, refundedTotal: 0 });
    expect(refundProblem({ amount: 50, reason: "مكسور", method: "cash", state })?.code).toBe("not_collected");
  });
  it("refuses more than is left", () => {
    expect(refundProblem({ amount: 600, reason: "مكسور", method: "cash", state: collected })?.code).toBe("over_refund");
  });
  it("refuses a refund with no reason", () => {
    expect(refundProblem({ amount: 50, reason: "  ", method: "cash", state: collected })?.code).toBe("missing_reason");
  });
  it("refuses a refund with no method", () => {
    expect(refundProblem({ amount: 50, reason: "مكسور", method: "", state: collected })?.code).toBe("missing_method");
  });
  it("takes a partial refund in piasters", () => {
    expect(refundProblem({ amount: 50.5, reason: "مكسور", method: "transfer", state: collected })).toBeNull();
  });
});

describe("the money state after the refund", () => {
  it("is refunded when the whole collection went back", () => {
    expect(refundStatusAfter(collected, 500)).toBe("refunded");
  });
  it("stays paid on a partial refund", () => {
    expect(refundStatusAfter(collected, 100)).toBe("paid");
  });
});
