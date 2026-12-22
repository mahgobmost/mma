import { describe, expect, it } from "vitest";
import { codCpa } from "./cod";

const base = { price: 500, productCost: 150, shipping: 60, returnCost: 40, confirmationRate: 0.8, deliveryRate: 0.9 };

describe("codCpa", () => {
  it("computes the documented formula", () => {
    const r = codCpa(base);
    expect(r.status).toBe("OK");
    if (r.status === "OK") expect(r.cpa).toBe(205.6); // 0.8*(0.9*(500-150-60) - 0.1*40)
  });
  it("handles delivery rate 0", () => {
    const r = codCpa({ ...base, deliveryRate: 0 });
    if (r.status === "OK") expect(r.cpa).toBe(-32);
  });
  it("handles delivery rate 1", () => {
    const r = codCpa({ ...base, deliveryRate: 1 });
    if (r.status === "OK") expect(r.cpa).toBe(232);
  });
  it("returns MISSING rather than inventing a number", () => {
    const r = codCpa({ ...base, productCost: null });
    expect(r.status).toBe("MISSING");
    if (r.status === "MISSING") expect(r.missing).toContain("تكلفة المنتج");
  });
  it("rejects negative numbers", () => {
    expect(codCpa({ ...base, shipping: -1 }).status).toBe("INVALID");
  });
  it("rejects rates above 1", () => {
    expect(codCpa({ ...base, confirmationRate: 1.2 }).status).toBe("INVALID");
  });
});
