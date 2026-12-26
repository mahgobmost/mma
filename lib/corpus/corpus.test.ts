import { describe, expect, it } from "vitest";
import {
  ANGLES,
  CLICHES,
  CORPUS_COUNTS,
  FRAMEWORKS,
  HOOKS,
  HOOKS_BY_AWARENESS,
  MIN_HOOKS_PER_STAGE,
  OBJECTIONS,
  PLATFORMS,
  SEGMENTS,
  clicheHits,
  isStory,
  numbersIn,
  pickHook,
  platformRule,
} from "./index";

// The numbers below were counted from the merged files, not typed from a report: run the module and
// they are what it prints. They are here so a silent change in the data fails loudly instead of
// quietly shrinking the library.
const MEASURED = { hooks: 700, objections: 478, segments: 260, angles: 297, frameworks: 81, cliches: 462, platforms: 7 };

describe("the corpus is two batches read as one", () => {
  it("counts what the files hold, and keeps both batches", () => {
    expect(CORPUS_COUNTS.hooks).toBe(MEASURED.hooks);
    expect(CORPUS_COUNTS.objections).toBe(MEASURED.objections);
    expect(CORPUS_COUNTS.segments).toBe(MEASURED.segments);
    expect(CORPUS_COUNTS.angles).toBe(MEASURED.angles);
    expect(CORPUS_COUNTS.frameworks).toBe(MEASURED.frameworks);
    expect(CORPUS_COUNTS.cliches).toBe(MEASURED.cliches);
    expect(CORPUS_COUNTS.platforms).toBe(MEASURED.platforms);
    expect(CORPUS_COUNTS.total).toBe(Object.values(MEASURED).reduce((a, b) => a + b, 0));
  });

  it("holds no phrase twice, and no empty row", () => {
    const dup = (rows: string[]) => rows.filter((text, i) => rows.indexOf(text) !== i);
    expect(dup(HOOKS.map((h) => h.text_ar))).toEqual([]);
    expect(dup(OBJECTIONS.map((o) => o.objection_ar))).toEqual([]);
    expect(dup(SEGMENTS.map((s) => s.name_ar))).toEqual([]);
    expect(dup(ANGLES.map((a) => a.name_ar))).toEqual([]);
    expect(dup(FRAMEWORKS.map((f) => f.name))).toEqual([]);
    expect(dup(CLICHES.map((c) => c.cliche_ar))).toEqual([]);
    expect(HOOKS.filter((h) => !h.text_ar.trim())).toEqual([]);
    expect(CLICHES.filter((c) => !c.alternative_ar.trim())).toEqual([]);
  });

  it("says nothing about numbers on its own", () => {
    // «رقم صادم» is a hook category, not a licence: the hook announces a number, the number itself
    // comes from the product facts. A digit in the library would be a number with no source.
    const withDigits = HOOKS.filter((h) => /[0-9٠-٩۰-۹]/.test(h.text_ar));
    expect(withDigits.map((h) => h.id)).toEqual([]);
  });

  it("knows how thick every awareness stage is", () => {
    for (const [stage, count] of Object.entries(HOOKS_BY_AWARENESS)) {
      expect(count, `${stage} has no hooks`).toBeGreaterThan(0);
    }
    expect(Object.values(HOOKS_BY_AWARENESS).reduce((a, b) => a + b, 0)).toBe(HOOKS.length);
  });
});

describe("a batch of copy does not repeat itself", () => {
  it("gives fifty copies fifty different hooks", () => {
    const used: string[] = [];
    const picked: string[] = [];
    for (let i = 0; i < 50; i += 1) {
      const pick = pickHook({ index: i, awareness: "consideration", segment: "أمهات", used });
      expect(pick.hook, `pick ${i} came back empty`).not.toBeNull();
      picked.push(pick.hook!.text_ar);
      used.push(pick.hook!.text_ar);
    }
    expect(new Set(picked).size).toBe(50);
  });

  it("gives twenty copies twenty different hooks", () => {
    const used: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      const pick = pickHook({ index: i, awareness: "decision", used });
      if (pick.hook) used.push(pick.hook.text_ar);
    }
    expect(new Set(used).size).toBe(20);
  });

  it("is the same hook for the same run, so a run can be replayed", () => {
    const a = pickHook({ index: 7, awareness: "problem_aware", segment: "طلبة" });
    const b = pickHook({ index: 7, awareness: "problem_aware", segment: "طلبة" });
    expect(a.hook?.id).toBe(b.hook?.id);
  });

  it("keeps a thin stage out of the rotation and says why", () => {
    // A stage thinner than the floor repeats inside one batch, and variety matters more than the
    // label. The picker falls back to the whole library and reports the reason instead of hiding it.
    const stageWithFewHooks = Object.entries(HOOKS_BY_AWARENESS).find(([, n]) => n < MIN_HOOKS_PER_STAGE);
    if (!stageWithFewHooks) return; // every stage is thick today; the floor still applies when one is not
    const pick = pickHook({ index: 0, awareness: stageWithFewHooks[0] });
    expect(pick.why).toContain("أقل من");
  });

  it("never presents a story as a testimonial", () => {
    const story = HOOKS.find((h) => h.category === "قصة") ?? null;
    expect(story, "the library lost its story hooks").not.toBeNull();
    expect(isStory(story)).toBe(true);
    expect(isStory(HOOKS.find((h) => h.category === "سؤال") ?? null)).toBe(false);
  });
});

describe("the blacklist and the numbers are read the same way everywhere", () => {
  it("catches a tired phrase however it is spelled", () => {
    expect(clicheHits("اقوي عرض فى مصر").length).toBeGreaterThan(0);
    // «ضمان سنة» is on the list and stays on it, but the guard exempts a service fact the product
    // really offers, so the list alone does not decide: the hit is reported, the exemption is judged.
    expect(clicheHits("ساعة بضمان سنة واستبدال خلال ١٤ يوم").map((c) => c.cliche_ar)).toContain("ضمان سنة");
    expect(clicheHits("ساعة بتصميم هادي وميناما للي بتحب التفاصيل")).toEqual([]);
  });

  it("reads Arabic-Indic digits as digits", () => {
    expect(numbersIn("٦٩٩ جنيه بدل 1,300")).toEqual(["699", "1300"]);
  });

  it("keeps the platform rules and their confidence apart", () => {
    expect(PLATFORMS.length).toBe(7);
    for (const rule of PLATFORMS) {
      expect(["official", "secondary", "practice"]).toContain(rule.confidence);
    }
    expect(platformRule("instagram")?.confidence).toBe("practice");
    expect(platformRule("myspace")).toBeNull();
  });
});
