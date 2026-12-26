// The design language holds only while the stylesheet still has what it names.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COLOR_ROLES, MOTION, RADIUS, RULES, SHADOWS, SPACING, STATES, TYPE, missingTokens, referencedTokens } from "./tokens";

const css = readFileSync("app/globals.css", "utf8");

describe("the scales are scales", () => {
  it("steps up by four pixels and never repeats a step", () => {
    const values = SPACING.map((step) => Number.parseInt(step.value, 10));
    expect(values).toEqual([4, 8, 12, 16, 24, 32, 48]);
    expect(new Set(SPACING.map((step) => step.name)).size).toBe(SPACING.length);
  });

  it("keeps the type sizes in order, with room for the Arabic line", () => {
    for (let i = 1; i < TYPE.length; i += 1) {
      const previous = TYPE[i - 1];
      const current = TYPE[i];
      if (!previous || !current) continue;
      expect(current.size, current.name).toBeLessThan(previous.size);
      expect(current.line, current.name).toBeGreaterThan(current.size);
    }
  });

  it("keeps the motion short enough to feel immediate and long enough to be seen", () => {
    expect(MOTION.fast).toBeLessThan(MOTION.base);
    expect(MOTION.base).toBeLessThan(MOTION.slow);
    for (const duration of [MOTION.fast, MOTION.base, MOTION.slow]) {
      expect(duration).toBeGreaterThanOrEqual(100);
      expect(duration).toBeLessThanOrEqual(300);
    }
  });
});

describe("every token the language names exists in the stylesheet", () => {
  it("finds no missing token in the real stylesheet", () => {
    expect(missingTokens(css)).toEqual([]);
  });

  it("reports a token the stylesheet dropped, instead of passing quietly", () => {
    // Every declaration of it, including the dark theme's own: one surviving copy is enough to pass.
    const withoutPrimary = css.replaceAll("--primary:", "--primary-renamed:");
    expect(missingTokens(withoutPrimary)).toContain("--primary");
    expect(missingTokens(css)).not.toContain("--primary");
  });

  it("names each token exactly once across the language", () => {
    const tokens = referencedTokens();
    expect(new Set(tokens).size).toBe(tokens.length);
    expect(tokens.length).toBe(RADIUS.length + COLOR_ROLES.length + SHADOWS.length);
  });
});

describe("the rules a screen follows", () => {
  it("covers every state a control can be in, each with a rule that can be checked", () => {
    const names = STATES.map((state) => state.state);
    for (const required of ["hover", "focus", "active", "disabled", "loading", "empty", "error", "unknown"]) {
      expect(names, required).toContain(required);
    }
    for (const state of STATES) expect(state.rule.trim().length, state.state).toBeGreaterThan(15);
  });

  it("gives every colour role a meaning, so nobody picks a colour by eye", () => {
    for (const role of COLOR_ROLES) {
      expect(role.use.trim(), role.token).not.toBe("");
      expect(role.token.startsWith("--"), role.token).toBe(true);
    }
  });

  it("states the rules that a reviewer can fail a screen against", () => {
    expect(RULES.length).toBeGreaterThanOrEqual(8);
    expect(RULES.join(" ")).toContain("ممنوع لون خام");
    expect(RULES.join(" ")).toContain("٤.٥:١");
  });
});
