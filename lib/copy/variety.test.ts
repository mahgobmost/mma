import { describe, expect, it } from "vitest";
import { isDuplicate, planFor, planSlice, similarity } from "./variety";

describe("planFor", () => {
  it("gives neighbouring copies different angles and segments", () => {
    const a = planFor(0);
    const b = planFor(1);
    const c = planFor(12);
    expect(a.angle).not.toBe(b.angle);
    expect(a.segment).not.toBe(c.segment);
  });

  it("covers every segment before repeating a pair", () => {
    const slice = planSlice(0, 96);
    const pairs = new Set(slice.map((p) => `${p.angle}|${p.segment}`));
    expect(pairs.size).toBe(96);
  });
});

describe("similarity", () => {
  it("calls two rewrites of one sentence the same", () => {
    const a = "ليه تدفعي كتير في ساعة فخمة لما ممكن تاخدي أحلى تصميم";
    const b = "ليه تدفعي كتير في ساعة فخمة لما تاخدي أحلى تصميم وبأقل سعر";
    expect(similarity(a, b)).toBeGreaterThan(0.6);
  });

  it("keeps different ideas apart", () => {
    const a = "هدية لصحابك تكون شيك من غير ما تحسي بفرق السعر";
    const b = "شاشة واضحة في الشمس وبطارية تكفي يومك كامل";
    expect(similarity(a, b)).toBeLessThan(0.2);
  });
});

describe("isDuplicate", () => {
  const base = { hook: "ليه تدفعي كتير في ساعة فخمة؟", body: "سعرها ٦٩٩ بدل ١٣٠٠ والدفع عند الاستلام", cta: "اطلبيها" };

  it("drops a copy whose hook repeats an existing one", () => {
    expect(isDuplicate({ ...base, hook: "ليه تدفعي كتير في ساعة فخمة" }, [base])).toBe(true);
  });

  it("keeps a copy with its own idea", () => {
    expect(isDuplicate({ hook: "هدية تفرح بيها حد غالي عليك؟", body: "ساعة بتصميم عصري وتغليف يليق", cta: "ابعتي رسالة" }, [base])).toBe(false);
  });
});
