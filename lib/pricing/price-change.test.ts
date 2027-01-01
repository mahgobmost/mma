// الحد، والاعتماد، والاعتماد الذاتي.
import { describe, expect, it } from "vitest";
import { canDecide, needsApproval, type PriceChangeInput } from "./price-change";

const base: PriceChangeInput = { oldPrice: 500, newPrice: 600, threshold: 50, requestedBy: "user-a" };

describe("حد التغيير", () => {
  it("فرق أكبر من الحد بيقف مستني اعتماد", () => {
    const decision = needsApproval(base);
    expect(decision.needsApproval).toBe(true);
    expect(decision.change).toBe(100);
    expect(decision.reason).toContain("محتاج اعتماد");
  });

  it("فرق يساوي الحد بالظبط بيعدّي — الحد مسموح", () => {
    expect(needsApproval({ ...base, newPrice: 550 }).needsApproval).toBe(false);
  });

  it("النزول بنفس خطر الطلوع: الفرق مطلق", () => {
    expect(needsApproval({ ...base, newPrice: 300 }).needsApproval).toBe(true);
  });

  it("منتج جديد مابيحتاجش اعتماد — مفيش سعر قديم يتغيّر", () => {
    const decision = needsApproval({ ...base, oldPrice: null });
    expect(decision.needsApproval).toBe(false);
    expect(decision.reason).toContain("منتج جديد");
  });

  it("نفس السعر مش تغيير", () => {
    expect(needsApproval({ ...base, newPrice: 500 }).needsApproval).toBe(false);
  });

  it("مفيش حد مسجّل = كل حاجة بتعدّي، والسبب مكتوب", () => {
    const decision = needsApproval({ ...base, threshold: null });
    expect(decision.needsApproval).toBe(false);
    expect(decision.reason).toContain("مفيش حد");
  });
});

describe("مين يعتمد", () => {
  it("مستخدم تاني يعتمد", () => {
    expect(canDecide(base, "user-b").ok).toBe(true);
  });

  it("اللي عدّل مايعتمدش تعديله", () => {
    const problem = canDecide(base, "user-a");
    expect(problem.ok).toBe(false);
    if (!problem.ok) expect(problem.code).toBe("self_approval");
  });

  it("طلب اتقرر مايتقررش تاني", () => {
    const problem = canDecide({ ...base, status: "approved" }, "user-b");
    expect(problem.ok).toBe(false);
    if (!problem.ok) expect(problem.code).toBe("already_decided");
  });

  it("طلب من غير طالب مايتعتمدش", () => {
    const problem = canDecide({ ...base, requestedBy: null }, "user-b");
    expect(problem.ok).toBe(false);
    if (!problem.ok) expect(problem.code).toBe("no_requester");
  });

  it("مفيش مستخدم معروف = مفيش اعتماد", () => {
    const problem = canDecide(base, null);
    expect(problem.ok).toBe(false);
    if (!problem.ok) expect(problem.code).toBe("no_user");
  });
});
