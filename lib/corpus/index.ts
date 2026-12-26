// The copy corpus, in one place, counted from the files.
//
// Two batches of the same library exist: the first arrived on 25 December and is what
// data/corpus/archive-2026-12-25 holds; the second arrived on 26 December and sits in data/corpus. The second is not a
// newer version of the first — it is mostly different material (no hook and no segment is shared,
// and only 37 of 200 clichés repeat). So the corpus is the union, deduplicated by normalised text,
// and nothing from either batch is dropped.
//
// Every count below is counted from the files, never typed by hand: a claim about the library that
// is not a count of the library is the kind of number this project keeps getting burned by.

import oldHooks from "../../data/corpus/archive-2026-12-25/hooks.json";
import oldObjections from "../../data/corpus/archive-2026-12-25/objections.json";
import oldSegments from "../../data/corpus/archive-2026-12-25/segments.json";
import oldAngles from "../../data/corpus/archive-2026-12-25/angles.json";
import oldFrameworks from "../../data/corpus/archive-2026-12-25/frameworks.json";
import oldCliches from "../../data/corpus/archive-2026-12-25/cliche_blacklist.json";
import oldPlatforms from "../../data/corpus/archive-2026-12-25/platform_rules.json";

import newHooks from "../../data/corpus/hooks.json";
import newObjections from "../../data/corpus/objections.json";
import newSegments from "../../data/corpus/segments.json";
import newAngles from "../../data/corpus/angles.json";
import newFrameworks from "../../data/corpus/frameworks.json";
import newCliches from "../../data/corpus/cliche_blacklist.json";
import newPlatforms from "../../data/corpus/platform_rules.json";

import { normalizeArabic } from "../skills/library";

export type Hook = {
  id: string;
  category: string;
  text_ar: string;
  when_to_use?: string;
  product_type?: string;
  awareness_stage?: string;
  when_it_wins?: string;
  when_it_backfires?: string;
  source?: string;
};

export type Objection = {
  id: string;
  objection_ar: string;
  root_fear?: string;
  best_response_ar?: string;
  proof_needed?: string;
  funnel_stage?: string;
  source?: string;
};

export type Segment = {
  id: string;
  name_ar: string;
  pains?: string[];
  desires?: string[];
  objections?: string[];
  buying_triggers?: string[];
  language_they_use?: string[];
  best_channels?: string[];
  source?: string;
};

export type Angle = {
  id: string;
  name_ar: string;
  psychology_basis?: string;
  mechanism?: string;
  when_it_wins?: string;
  when_it_backfires?: string;
  example_ar?: string;
  source?: string;
};

export type Framework = {
  id: string;
  name: string;
  origin?: string;
  structure_steps?: string[];
  when_to_use?: string;
  failure_modes?: string[];
  example_ar?: string;
  source?: string;
};

export type Cliche = {
  id: string;
  cliche_ar: string;
  why_tired: string;
  alternative_ar: string;
  source?: string;
  when_it_backfires?: string;
};

export type PlatformRule = {
  platform: string;
  best_length?: string;
  first_3_seconds?: string;
  writing_style?: string | string[];
  allowed_cta?: string[];
  forbidden?: string[];
  success_patterns?: string[];
  source?: string;
  source_url?: string;
  confidence?: string;
  note?: string;
};

type Bag<T> = { items: T[] };

/** The three-character slices of a phrase, normalised. A cheap way to shortlist before comparing. */
function trigrams(text: string): Set<string> {
  const norm = normalizeArabic(text).replace(/\s+/g, " ");
  const out = new Set<string>();
  for (let i = 0; i + 3 <= norm.length; i += 1) out.add(norm.slice(i, i + 3));
  return out;
}

/** How much of two phrases' three-character slices they share. Used only to skip hopeless pairs. */
function dice(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const gram of a) if (b.has(gram)) shared += 1;
  return (2 * shared) / (a.size + b.size);
}

/**
 * Character similarity: twice the length of the longest common run of characters over the two
 * lengths. This is the ratio that reads «ساعة بضمان سنة» and «ساعة بضمانه سنة» as one phrase, which
 * a word count does not, because Arabic writes the same word several ways.
 */
export function similarity(a: string, b: string): number {
  const left = normalizeArabic(a);
  const right = normalizeArabic(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const rows = left.length;
  const cols = right.length;
  let previous = new Uint16Array(cols + 1);
  let current = new Uint16Array(cols + 1);
  for (let i = 1; i <= rows; i += 1) {
    for (let j = 1; j <= cols; j += 1) {
      const diagonal = (previous[j - 1] ?? 0) + 1;
      const up = previous[j] ?? 0;
      const back = current[j - 1] ?? 0;
      current[j] = left[i - 1] === right[j - 1] ? diagonal : Math.max(up, back);
    }
    const swap = previous;
    previous = current;
    current = swap;
    current.fill(0);
  }
  const common = previous[cols] ?? 0;
  return (2 * common) / (rows + cols);
}

/** Anything at or above this is the same idea in different words, and only the first is kept. */
export const SIMILAR_AT = 0.8;

/**
 * Keep the first sighting of a phrase: identical after normalisation, or similar enough that the
 * second says what the first already said. The second batch is mostly new material, but «mostly» is
 * not «all», and a library of seven hundred where two hundred repeat is not a varied library.
 */
function dedupe<T>(rows: T[], key: (row: T) => string): T[] {
  const seen = new Set<string>();
  const kept: Array<{ norm: string; grams: Set<string> }> = [];
  const out: T[] = [];
  for (const row of rows) {
    const norm = normalizeArabic(key(row));
    if (!norm || seen.has(norm)) continue;
    const grams = trigrams(norm);
    let duplicate = false;
    for (const other of kept) {
      // Length is a cheap filter before anything else: two phrases of very different length cannot
      // be 80% the same.
      if (Math.abs(other.norm.length - norm.length) > Math.max(12, norm.length * 0.4)) continue;
      if (dice(grams, other.grams) < 0.5) continue;
      if (similarity(norm, other.norm) >= SIMILAR_AT) {
        duplicate = true;
        break;
      }
    }
    if (duplicate) continue;
    seen.add(norm);
    kept.push({ norm, grams });
    out.push(row);
  }
  return out;
}

const oldHookRows = (oldHooks as unknown as Bag<Hook>).items ?? [];
const oldObjectionRows = (oldObjections as unknown as Bag<Objection>).items ?? [];
const oldSegmentRows = (oldSegments as unknown as Bag<Segment>).items ?? [];
const oldAngleRows = (oldAngles as unknown as Bag<Angle>).items ?? [];
const oldFrameworkRows = (oldFrameworks as unknown as Bag<Framework>).items ?? [];
const oldClicheRows = (oldCliches as unknown as Bag<Record<string, string>>).items ?? [];

// The 25 December batch called the replacement «alternative_ar»; the 26 December batch calls it
// «replacement_ar». One word in the rest of the code, so the two batches can be read as one list.
const asCliche = (row: Record<string, string>): Cliche => ({
  id: row.id ?? "",
  cliche_ar: row.cliche_ar ?? "",
  why_tired: row.why_tired ?? "",
  alternative_ar: row.alternative_ar ?? row.replacement_ar ?? "",
  source: row.source ?? "",
  when_it_backfires: row.when_it_backfires ?? "",
});

export const HOOKS: Hook[] = dedupe(
  [...oldHookRows, ...(newHooks as unknown as Hook[])].filter((h) => (h.text_ar ?? "").trim().length > 0),
  (h) => h.text_ar,
);

export const OBJECTIONS: Objection[] = dedupe(
  [...oldObjectionRows, ...(newObjections as unknown as Objection[])].filter((o) => (o.objection_ar ?? "").trim().length > 0),
  (o) => o.objection_ar,
);

export const SEGMENTS: Segment[] = dedupe(
  [...oldSegmentRows, ...(newSegments as unknown as Segment[])].filter((s) => (s.name_ar ?? "").trim().length > 0),
  (s) => s.name_ar,
);

export const ANGLES: Angle[] = dedupe(
  [...oldAngleRows, ...(newAngles as unknown as Angle[])].filter((a) => (a.name_ar ?? "").trim().length > 0),
  (a) => a.name_ar,
);

export const FRAMEWORKS: Framework[] = dedupe(
  [...oldFrameworkRows, ...(newFrameworks as unknown as Framework[])].filter((f) => (f.name ?? "").trim().length > 0),
  (f) => f.name,
);

export const CLICHES: Cliche[] = dedupe(
  [...oldClicheRows.map(asCliche), ...(newCliches as unknown as Record<string, string>[]).map(asCliche)].filter(
    (c) => (c.cliche_ar ?? "").trim().length > 0,
  ),
  (c) => c.cliche_ar,
);

// The 26 December platform file is the richer one: seven platforms, each with a confidence level and
// the page it came from. A platform only the older file knows is kept, so nothing is lost.
const platformRows = (): PlatformRule[] => {
  const fresh = ((newPlatforms as unknown as { platforms: PlatformRule[] }).platforms ?? []).slice();
  const seen = new Set(fresh.map((p) => p.platform.toLowerCase()));
  const older = ((oldPlatforms as unknown as { platforms: Array<Record<string, unknown>> }).platforms ?? []) as PlatformRule[];
  for (const row of older) {
    if (!row?.platform || seen.has(row.platform.toLowerCase())) continue;
    seen.add(row.platform.toLowerCase());
    fresh.push(row);
  }
  return fresh;
};

export const PLATFORMS: PlatformRule[] = platformRows();

/** Counted, not typed. Every screen that claims a library size reads this. */
export const CORPUS_COUNTS = {
  hooks: HOOKS.length,
  objections: OBJECTIONS.length,
  segments: SEGMENTS.length,
  angles: ANGLES.length,
  frameworks: FRAMEWORKS.length,
  cliches: CLICHES.length,
  platforms: PLATFORMS.length,
  get total() {
    return this.hooks + this.objections + this.segments + this.angles + this.frameworks + this.cliches + this.platforms;
  },
};

/** How many hooks each awareness stage really has, so a thin stage can be kept out of the rotation. */
export const HOOKS_BY_AWARENESS: Record<string, number> = HOOKS.reduce<Record<string, number>>((acc, hook) => {
  const key = (hook.awareness_stage ?? "unknown").trim();
  acc[key] = (acc[key] ?? 0) + 1;
  return acc;
}, {});

/** A stage with fewer hooks than this repeats itself inside one batch, so it is not picked. */
export const MIN_HOOKS_PER_STAGE = 15;

export function platformRule(platform: string): PlatformRule | null {
  const want = platform.trim().toLowerCase();
  return PLATFORMS.find((row) => row.platform.trim().toLowerCase() === want) ?? null;
}

const NORMALISED_CLICHES = CLICHES.map((item) => ({ item, norm: normalizeArabic(item.cliche_ar) })).filter((row) => row.norm.length >= 5);

/** Every tired phrase the text says. Spelling is normalised first: Arabic is written several ways. */
export function clicheHits(text: string): Array<{ cliche_ar: string; why_tired: string; alternative_ar: string }> {
  const haystack = ` ${normalizeArabic(text)} `;
  const out: Array<{ cliche_ar: string; why_tired: string; alternative_ar: string }> = [];
  for (const { item, norm } of NORMALISED_CLICHES) {
    if (haystack.includes(norm)) out.push({ cliche_ar: item.cliche_ar, why_tired: item.why_tired, alternative_ar: item.alternative_ar });
  }
  return out;
}

export type HookPick = {
  hook: Hook | null;
  stage: string | null;
  considered: number;
  why: string;
};

// A small deterministic shuffle: the same (index, seed) always gives the same hook, so a run can be
// replayed, and different indices walk the list instead of landing on the same three hooks.
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Pick a hook for one copy.
 *
 * Order of preference: the requested awareness stage (only if the stage is thick enough to vary),
 * then any stage, then the whole library. A hook already used in this batch is skipped, so a batch
 * of twenty never says the same opening twice.
 */
export function pickHook(input: {
  index: number;
  awareness?: string;
  productType?: string;
  segment?: string;
  used?: string[];
}): HookPick {
  const used = new Set((input.used ?? []).map((t) => normalizeArabic(t)));
  const fresh = (rows: Hook[]) => rows.filter((h) => !used.has(normalizeArabic(h.text_ar)));

  const byProduct = (rows: Hook[]) =>
    rows.filter((h) => {
      const type = (h.product_type ?? "general").trim();
      return type === "general" || !input.productType || type === input.productType;
    });

  const wanted = (input.awareness ?? "").trim();
  const stageIsThick = wanted !== "" && (HOOKS_BY_AWARENESS[wanted] ?? 0) >= MIN_HOOKS_PER_STAGE;

  const stages: Array<{ rows: Hook[]; stage: string | null; why: string }> = [];
  if (stageIsThick) {
    stages.push({ rows: HOOKS.filter((h) => (h.awareness_stage ?? "").trim() === wanted), stage: wanted, why: "المرحلة المطلوبة" });
  } else if (wanted) {
    stages.push({ rows: [], stage: null, why: `مرحلة «${wanted}» عندها ${HOOKS_BY_AWARENESS[wanted] ?? 0} هوك — أقل من ${MIN_HOOKS_PER_STAGE} فمش بنختار منها` });
  }
  stages.push({ rows: HOOKS, stage: null, why: "كل المكتبة" });

  for (const attempt of stages) {
    if (attempt.rows.length === 0) continue;
    const candidates = fresh(byProduct(attempt.rows));
    const pool = candidates.length ? candidates : fresh(attempt.rows);
    if (pool.length === 0) continue;
    const at = (hash(`${input.segment ?? ""}|${input.index}`) + input.index * 37) % pool.length;
    const chosen = pool[at];
    if (!chosen) continue;
    return { hook: chosen, stage: attempt.stage ?? (chosen.awareness_stage ?? null), considered: pool.length, why: attempt.why };
  }
  return { hook: null, stage: null, considered: 0, why: "المكتبة خلصت — كل الهوكس اتستخدمت في الدفعة" };
}

/**
 * «قصة» is a story the writer tells, never a customer's testimonial. A copy built on one must not be
 * presented as proof from a buyer.
 */
export function isStory(hook: Hook | null): boolean {
  return (hook?.category ?? "").trim() === "قصة";
}

/** The numbers a text states, with Arabic-Indic digits read as digits. */
export function numbersIn(text: string): string[] {
  const ascii = text
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  return Array.from(new Set(ascii.match(/\d[\d,٫.]{0,6}/g) ?? [])).map((n) => n.replace(/[.,]$/, "").replace(/,/g, ""));
}

/** Every pair that is too close to be two different entries. The test asserts this is empty. */
export function nearDuplicates<T>(rows: T[], key: (row: T) => string, at = SIMILAR_AT): Array<{ a: string; b: string; ratio: number }> {
  const prepared = rows.map((row) => {
    const norm = normalizeArabic(key(row));
    return { text: key(row), norm, grams: trigrams(norm) };
  });
  const out: Array<{ a: string; b: string; ratio: number }> = [];
  for (let i = 0; i < prepared.length; i += 1) {
    for (let j = i + 1; j < prepared.length; j += 1) {
      const left = prepared[i]!;
      const right = prepared[j]!;
      if (!left.norm || !right.norm) continue;
      if (Math.abs(left.norm.length - right.norm.length) > Math.max(12, left.norm.length * 0.4)) continue;
      if (dice(left.grams, right.grams) < 0.5) continue;
      const ratio = similarity(left.norm, right.norm);
      if (ratio >= at) out.push({ a: left.text, b: right.text, ratio: Math.round(ratio * 100) / 100 });
    }
  }
  return out;
}

/** The counts, as text, so a report prints the library instead of claiming it. */
export function corpusReport(): string {
  const c = CORPUS_COUNTS;
  return [
    `hooks ${c.hooks}`,
    `objections ${c.objections}`,
    `segments ${c.segments}`,
    `angles ${c.angles}`,
    `frameworks ${c.frameworks}`,
    `cliches ${c.cliches}`,
    `platforms ${c.platforms}`,
    `total ${c.total}`,
  ].join(" · ");
}
