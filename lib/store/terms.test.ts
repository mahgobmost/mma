import { describe, expect, it } from "vitest";
import { TERMS_CODE, termsProblem, termsRequired } from "./terms";

describe("termsProblem", () => {
  it("refuses an order with no acceptance when the shop asks for one", () => {
    const out = termsProblem({ accepted: undefined, required: true });
    expect(out?.code).toBe(TERMS_CODE);
    expect(out?.message).toContain("الشروط");
  });

  it("refuses a value that is not a real acceptance", () => {
    expect(termsProblem({ accepted: "true", required: true })?.code).toBe(TERMS_CODE);
    expect(termsProblem({ accepted: 1, required: true })?.code).toBe(TERMS_CODE);
  });

  it("lets a real acceptance through", () => {
    expect(termsProblem({ accepted: true, required: true })).toBeNull();
  });

  it("says nothing when the shop never asked", () => {
    expect(termsProblem({ accepted: false, required: false })).toBeNull();
  });
});

describe("termsRequired", () => {
  it("is off unless the page says so", () => {
    expect(termsRequired(null)).toBe(false);
    expect(termsRequired({})).toBe(false);
    expect(termsRequired({ requireTerms: "yes" })).toBe(false);
    expect(termsRequired({ requireTerms: true })).toBe(true);
  });
});
