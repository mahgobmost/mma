// The library is data with a contract: the counts are real, retrieval is mandatory, combinations
// spread, and the blacklist actually catches a cliché however it is spelled.
import { describe, expect, it } from "vitest";
import { CLICHES, LIBRARY, combine, clicheHits, normalizeArabic, platformGuidance, retrieve } from "./library";

describe("skill library", () => {
  it("counts every file from itself, and the total is the sum of what it counted", () => {
    // The counts are printed rather than frozen: the library grows when a batch arrives, and a test
    // that breaks on a new batch gets weakened until it passes for any reason. What must hold is that
    // every list has entries and the total is their sum.
    // eslint-disable-next-line no-console
    console.log(`[library] ${JSON.stringify(LIBRARY)}`);
    for (const [name, count] of Object.entries(LIBRARY)) {
      if (name === "total") continue;
      expect(count, `${name} is empty`).toBeGreaterThan(0);
    }
    expect(LIBRARY.total).toBe(
      LIBRARY.hooks + LIBRARY.angles + LIBRARY.frameworks + LIBRARY.segments + LIBRARY.objections + LIBRARY.platforms + LIBRARY.cliches,
    );
  });

  it("retrieves pools that fit the request, never the whole library", () => {
    const pools = retrieve({ product: "ساعة ذكية", audience: "بنت ٢٥ سنة", channel: "instagram", awareness: "problem_aware" }, undefined, 12);
    expect(pools.segments.length).toBeGreaterThan(0);
    expect(pools.segments.length).toBeLessThanOrEqual(12);
    expect(pools.angles.length).toBeGreaterThan(0);
    expect(pools.frameworks.length).toBeGreaterThan(0);
    expect(pools.objections.length).toBeGreaterThan(0);
    expect(pools.platform?.id).toBe("pr-instagram");
    const stageHooks = pools.hooks.problem_aware ?? [];
    expect(stageHooks.length).toBeGreaterThan(0);
    for (const hook of stageHooks) expect(hook.awareness_stage).toBe("problem_aware");
  });

  it("gives 100 copies 100 different combinations across all five stages", () => {
    const pools = retrieve({ product: "ساعة ذكية", audience: "أم", channel: "instagram" }, undefined, 24);
    const combos = Array.from({ length: 100 }, (_, i) => combine(pools, i));
    expect(new Set(combos.map((c) => c.key)).size).toBe(100);
    expect(new Set(combos.map((c) => c.awareness)).size).toBe(5);
  });

  it("catches a blacklisted cliché in the spellings Arabic actually uses", () => {
    const first = CLICHES[0];
    expect(first).toBeDefined();
    expect(clicheHits(`جرب ${first!.cliche_ar} وهتشوف`).length).toBeGreaterThanOrEqual(1);
    expect(clicheHits("ده أفضل جودة وأقل سعر بصراحة").length).toBeGreaterThanOrEqual(1);
    expect(normalizeArabic("أفضل جودة")).toBe(normalizeArabic("افضل جوده"));
    expect(clicheHits("ساعة بشاشة كبيرة وبطارية بتقعد يومين").length).toBe(0);
  });

  it("keeps platform guidance as data with an override, not constants in code", () => {
    const plain = platformGuidance("instagram");
    expect(plain.platform).toBeTruthy();
    expect(plain.lines.length).toBeGreaterThan(0);
    const overridden = platformGuidance("instagram", JSON.stringify({ "pr-instagram": { writing_style: ["أسلوب مختلف"] } }));
    expect(overridden.lines.some((line: string) => line.includes("أسلوب مختلف"))).toBe(true);
    expect(platformGuidance("generic").platform).toBeNull();
  });
});
