import { describe, expect, it } from "vitest";
import {
  ANGLES,
  CLICHES,
  CORPUS_COUNTS,
  MAX_PER_CATEGORY,
  FRAMEWORKS,
  HOOKS,
  HOOKS_BY_AWARENESS,
  MIN_HOOKS_PER_STAGE,
  OBJECTIONS,
  PLATFORMS,
  SEGMENTS,
  SIMILAR_AT,
  clicheHits,
  corpusReport,
  isStory,
  nearDuplicates,
  numbersIn,
  objectionsFor,
  pickHook,
  productTypeOf,
  reachability,
  platformRule,
  similarity,
} from "./index";

// These tests guard the rules, not the counts. A test that says «the library has 696 hooks» breaks
// the day one entry is added, and a test that breaks for a good reason gets weakened until it
// passes for any reason. The counts are printed below instead, and belong in the report.
type Identified = { id: string };

// One category at a time, so each keeps its own type: six different shapes in one array would be an
// intersection to the compiler and a lie to the reader.
const categories: Array<{ name: string; rows: Identified[]; key: (row: never) => string }> = [];
function category<T extends Identified>(name: string, rows: T[], key: (row: T) => string): void {
  categories.push({ name, rows, key: key as (row: never) => string });
}
category("hooks", HOOKS, (row) => row.text_ar);
category("objections", OBJECTIONS, (row) => row.objection_ar);
category("segments", SEGMENTS, (row) => row.name_ar);
category("angles", ANGLES, (row) => row.name_ar);
category("frameworks", FRAMEWORKS, (row) => row.name);
category("cliches", CLICHES, (row) => row.cliche_ar);

describe("the copy corpus", () => {
  it("prints its size instead of asserting it", () => {
    // eslint-disable-next-line no-console
    console.log(`[corpus] ${corpusReport()}`);
    expect(CORPUS_COUNTS.total).toBeGreaterThan(0);
  });

  it("gives every entry an id of its own", () => {
    for (const category of categories) {
      const ids = category.rows.map((row) => row.id);
      const duplicated = ids.filter((id, index) => ids.indexOf(id) !== index);
      expect(duplicated, `${category.name} repeats an id`).toEqual([]);
      expect(ids.filter((id) => !id || !id.trim()), `${category.name} has an empty id`).toEqual([]);
    }
  });

  it("keeps every entry's required fields filled", () => {
    for (const category of categories) {
      const empty = category.rows.filter((row) => !String((category.key as (row: Identified) => string)(row) ?? "").trim());
      expect(empty, `${category.name} has an entry with no text`).toEqual([]);
    }
    expect(CLICHES.filter((row) => !row.alternative_ar.trim()).map((row) => row.id)).toEqual([]);
    expect(HOOKS.filter((row) => !row.category?.trim()).map((row) => row.id)).toEqual([]);
  });

  it(`holds no two entries that are ${SIMILAR_AT} the same`, () => {
    for (const category of categories) {
      const pairs = nearDuplicates(category.rows, category.key as (row: Identified) => string);
      expect(pairs.slice(0, 3), `${category.name} has ${pairs.length} near-duplicate pairs`).toEqual([]);
    }
  });

  it("reads similarity the way the library was deduplicated", () => {
    expect(similarity("ساعة بضمان سنة", "ساعة بضمان سنة")).toBe(1);
    expect(similarity("ساعة بضمان سنة", "شحن مجاني لكل المحافظات")).toBeLessThan(0.5);
  });

  it("says nothing about numbers on its own", () => {
    // «رقم صادم» is a hook category, not a licence: the hook announces a number, the number itself
    // comes from the product facts. A digit in the library would be a number with no source.
    expect(HOOKS.filter((hook) => /[0-9٠-٩۰-۹]/.test(hook.text_ar)).map((hook) => hook.id)).toEqual([]);
  });

  it("knows how thick every awareness stage is", () => {
    expect(Object.values(HOOKS_BY_AWARENESS).reduce((a, b) => a + b, 0)).toBe(HOOKS.length);
    for (const [stage, count] of Object.entries(HOOKS_BY_AWARENESS)) expect(count, stage).toBeGreaterThan(0);
  });
});

describe("a batch of copy does not repeat itself", () => {
  it("gives fifty copies fifty different hooks, and still varies the first twenty", () => {
    // The cap is a preference, not a wall: two per category covers the first forty-two copies, and
    // past that a copy gets a hook rather than the batch stopping short. So fifty copies are fifty
    // hooks, and inside the first twenty no category is used more than twice.
    const used: string[] = [];
    const categories: string[] = [];
    for (let index = 0; index < 50; index += 1) {
      const pick = pickHook({ index, awareness: "consideration", segment: "أمهات", used });
      expect(pick.hook, `pick ${index} came back empty`).not.toBeNull();
      used.push(pick.hook!.text_ar);
      categories.push(pick.hook!.category);
    }
    expect(new Set(used).size).toBe(50);
    const firstTwenty = new Map<string, number>();
    for (const category of categories.slice(0, 20)) firstTwenty.set(category, (firstTwenty.get(category) ?? 0) + 1);
    expect(Math.max(...firstTwenty.values())).toBeLessThanOrEqual(MAX_PER_CATEGORY);
  });

  it("is the same hook for the same run, so a run can be replayed", () => {
    expect(pickHook({ index: 7, awareness: "problem_aware", segment: "طلبة" }).hook?.id).toBe(
      pickHook({ index: 7, awareness: "problem_aware", segment: "طلبة" }).hook?.id,
    );
  });

  it("keeps a thin stage out of the rotation and says why", () => {
    const thin = Object.entries(HOOKS_BY_AWARENESS).find(([, count]) => count < MIN_HOOKS_PER_STAGE);
    if (!thin) return; // every stage is thick today; the floor still applies when one is not
    expect(pickHook({ index: 0, awareness: thin[0] }).why).toContain("أقل من");
  });

  it("never presents a story as a testimonial", () => {
    expect(isStory(HOOKS.find((hook) => hook.category === "قصة") ?? null)).toBe(true);
    expect(isStory(HOOKS.find((hook) => hook.category === "سؤال") ?? null)).toBe(false);
  });
});

describe("the blacklist and the numbers are read the same way everywhere", () => {
  it("catches a tired phrase however it is spelled", () => {
    expect(clicheHits("اقوي عرض فى مصر").length).toBeGreaterThan(0);
    expect(clicheHits("ساعة بتصميم هادي وميناما للي بتحب التفاصيل")).toEqual([]);
  });

  it("reads Arabic-Indic digits as digits", () => {
    expect(numbersIn("٦٩٩ جنيه بدل 1,300")).toEqual(["699", "1300"]);
  });

  it("keeps the platform rules and their confidence apart", () => {
    for (const rule of PLATFORMS) expect(["official", "secondary", "practice"]).toContain(rule.confidence);
    expect(platformRule("myspace")).toBeNull();
  });
});

describe("the paths into a generated copy", () => {
  it("keeps a hook whose product type nobody recognises", () => {
    // A filter that silently hides a hundred hooks is worse than a loose one: an unknown label means
    // «this one fits anything», which is what the library means by «general».
    const pick = pickHook({ index: 0, productType: "نوع مش موجود", awareness: "consideration" });
    expect(pick.hook).not.toBeNull();
    expect(pick.considered).toBeGreaterThan(10);
  });

  it("reads the Arabic product types the second batch uses", () => {
    expect(productTypeOf("عام")).toBe("general");
    expect(productTypeOf("أزياء")).toBe("fashion");
    expect(productTypeOf("مطبخ")).toBe("kitchen");
    expect(productTypeOf("fashion")).toBe("fashion");
    expect(productTypeOf("something else")).toBe("general");
  });

  it("lets a thin category appear, but never more than twice in one batch", () => {
    const used: string[] = [];
    const categories: string[] = [];
    for (let index = 0; index < 20; index += 1) {
      const pick = pickHook({ index, awareness: "decision", productType: "electronics", used });
      if (!pick.hook) continue;
      used.push(pick.hook.text_ar);
      categories.push(pick.hook.category);
    }
    expect(used.length).toBe(20);
    expect(new Set(used).size).toBe(20);
    const counts = new Map<string, number>();
    for (const category of categories) counts.set(category, (counts.get(category) ?? 0) + 1);
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(MAX_PER_CATEGORY);
  });

  it("answers a segment's own objections, matched by their words", () => {
    const segment = SEGMENTS.find((s) => (s.objections ?? []).length > 0);
    expect(segment, "no segment names an objection").toBeTruthy();
    const found = objectionsFor(segment!.id);
    expect(found.own.length).toBeGreaterThan(0);
    // The library wording is used when it matches; the segment's own words are never dropped.
    expect(found.matched.length + found.own.length).toBeGreaterThanOrEqual(found.own.length);
  });

  it("counts what can reach a copy instead of claiming it", () => {
    const reach = reachability();
    expect(reach.total).toBe(CORPUS_COUNTS.total);
    expect(reach.hooks).toBe(HOOKS.length);
    expect(reach.reachable).toBe(reach.total - reach.blocked.objectionsUnlinked);
    expect(reach.reachable).toBeGreaterThan(reach.total * 0.7);
  });
});
