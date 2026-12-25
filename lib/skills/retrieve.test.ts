import { describe, expect, it } from "vitest";
import { applyOutcome, retrieve, weightOf } from "./retrieve";

describe("retrieve", () => {
  it("returns a short list per kind, never the whole corpus", () => {
    const r = retrieve({ product: "ساعة ذكية نسائية", audience: "بنت بتشتري لنفسها", channel: "instagram", awareness: "problem_aware" });
    expect(r.frameworks.length).toBeLessThanOrEqual(3);
    expect(r.hooks.length).toBeLessThanOrEqual(3);
    expect(r.platform.length).toBeGreaterThan(0);
    expect(r.against.product).toContain("ساعة");
  });

  it("says why each entry was picked", () => {
    const r = retrieve({ product: "هدية", audience: "بتشتري هدية لصاحبتها", channel: "instagram" });
    expect(r.angles[0]!.why.length).toBeGreaterThan(3);
  });

  it("prefers hooks that fit the awareness stage", () => {
    const r = retrieve({ product: "ساعة", awareness: "most_aware" });
    expect(["scarcity", "warning"]).toContain(r.hooks[0]!.item.key);
  });

  it("lets an earned weight move an entry up", () => {
    const plain = retrieve({ product: "ساعة" }, undefined, 3);
    const weighted = retrieve({ product: "ساعة" }, { gift: 2.5, comfort: 2.4, belonging: 2.3 }, 3);
    expect(plain.angles[0]!.item.key).not.toBe(weighted.angles[0]!.item.key);
  });
});

describe("applyOutcome", () => {
  it("moves weights up on a win and down on a loss, inside the bounds", () => {
    let w: Record<string, number> = {};
    w = applyOutcome(w, ["pas", "saving"], "win");
    expect(weightOf(w, "pas")).toBeCloseTo(1.15);
    for (let i = 0; i < 40; i += 1) w = applyOutcome(w, ["pas"], "win");
    expect(weightOf(w, "pas")).toBe(3);
    for (let i = 0; i < 40; i += 1) w = applyOutcome(w, ["pas"], "loss");
    expect(weightOf(w, "pas")).toBe(0.2);
  });
});
