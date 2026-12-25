// The library is data with a contract: the counts are real, retrieval is mandatory, combinations
// spread, and the blacklist actually catches a cliché however it is spelled.
import { describe, expect, it } from "vitest";

describe("skill library", () => {
  import { CLICHES, LIBRARY, combine, clicheHits, normalizeArabic, platformGuidance, retrieve } from "./library";

  it("the library is 807 items and every file is counted from itself", () => {
    expect(LIBRARY.total).toBe(1227);
    expect(LIBRARY.hooks).toBe(400);
    expect(LIBRARY.angles).toBe(180);
    expect(LIBRARY.frameworks).toBe(60);
    expect(LIBRARY.segments).toBe(100);
    expect(LIBRARY.objections).toBe(180);
    expect(LIBRARY.platforms).toBe(7);
    expect(LIBRARY.cliches).toBe(300);
  });

    it("retrieval returns pools that fit the request, never the whole library", () => {
    const pools = retrieve({ product: "ساعة ذكية", audience: "بنت ٢٥ سنة", channel: "instagram", awareness: "problem_aware" }, undefined, 12);
    expect(pools.segments.length > 0 && pools.segments.length <= 12).toBeTruthy();
    expect(pools.angles.length > 0 && pools.angles.length <= 12).toBeTruthy();
    expect(pools.frameworks.length > 0).toBeTruthy();
    expect(pools.objections.length > 0).toBeTruthy();
    expect(pools.platform?.id).toBe("pr-instagram");
    expect(pools.hooks.problem_aware!.length > 0).toBeTruthy();
    for (const hook of pools.hooks.problem_aware!) expect(hook.awareness_stage).toBe("problem_aware");
  });

    it("100 copies get 100 different combinations", () => {
    const pools = retrieve({ product: "ساعة ذكية", audience: "أم", channel: "instagram" }, undefined, 24);
    const keys = Array.from({ length: 100 }, (_, i) => combine(pools, i).key);
    expect(new Set(keys).size).toBe(100);
    const stages = new Set(Array.from({ length: 100 }, (_, i) => combine(pools, i).awareness));
    expect(stages.size).toBe(5);
  });

    it("a blacklisted cliché is caught, with the spellings Arabic actually uses", () => {
    const first = CLICHES[0]!;
    expect(clicheHits(`جرب ${first.cliche_ar} وهتشوف`).length >= 1).toBeTruthy();
    expect(clicheHits("ده أفضل جودة وأقل سعر بصراحة").length >= 1).toBeTruthy();
    expect(normalizeArabic("أفضل جودة")).toBe(normalizeArabic("افضل جوده"));
    expect(clicheHits("ساعة بشاشة كبيرة وبطارية تدوم").length).toBe(0);
  });

    it("platform guidance is data and can be overridden without touching code", () => {
    const plain = platformGuidance("instagram");
    expect(plain.platform && plain.lines.length > 0).toBeTruthy();
    const overridden = platformGuidance("instagram", JSON.stringify({ "pr-instagram": { writing_style: "أسلوب مختلف" } }));
    expect(overridden.lines.some((l) => l.includes("أسلوب مختلف"))).toBeTruthy();
    expect(platformGuidance("generic").platform).toBe(null);
  });

});
