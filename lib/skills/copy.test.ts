import { describe, expect, it } from "vitest";
import { FRAMEWORKS, HOOK_TYPES, OBJECTIONS, SEGMENTS, pickFor, platformRules } from "./copy";

describe("the corpus", () => {
  it("carries the frameworks the owner named, each with when it applies", () => {
    const keys = FRAMEWORKS.map((f) => f.key);
    for (const k of ["pas", "aida", "four_ps", "bab", "schwartz_awareness", "fab", "objection_first"]) expect(keys).toContain(k);
    expect(FRAMEWORKS.every((f) => f.when.length > 5 && f.structure.length >= 3)).toBe(true);
  });

  it("names nine kinds of hook and eight segments, each with a pain and a desire", () => {
    expect(HOOK_TYPES).toHaveLength(9);
    expect(SEGMENTS).toHaveLength(8);
    expect(SEGMENTS.every((s) => s.pain && s.desire)).toBe(true);
    expect(OBJECTIONS.length).toBeGreaterThanOrEqual(5);
  });
});

describe("pickFor", () => {
  it("moves the framework, angle and segment apart as the index grows", () => {
    const a = pickFor(0);
    const b = pickFor(1);
    const c = pickFor(FRAMEWORKS.length);
    expect(a.framework.key).not.toBe(b.framework.key);
    expect(a.angle.key).not.toBe(c.angle.key);
  });

  it("gives a thousand copies a wide spread", () => {
    const combos = new Set(Array.from({ length: 1000 }, (_, i) => {
      const p = pickFor(i);
      return `${p.framework.key}|${p.hook.key}|${p.angle.key}|${p.segment.key}`;
    }));
    expect(combos.size).toBeGreaterThan(300);
  });
});

describe("platformRules", () => {
  it("returns the rules for a known channel and nothing for an unknown one", () => {
    expect(platformRules("instagram").length).toBeGreaterThan(0);
    expect(platformRules("carrier_pigeon")).toEqual([]);
  });
});
