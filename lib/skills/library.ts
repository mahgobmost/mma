// The skill library: 807 items, loaded as data, retrieved per request, never hardcoded.
//
// The owner's library arrived as seven JSON files (hooks 300 · angles 120 · frameworks 40 ·
// segments 60 · objections 80 · platform rules 7 · cliché blacklist 200). They live in
// lib/skills/data and this module is the only way the rest of the code touches them:
//
//   retrieve()  picks the items that fit this product, audience, channel and awareness stage, and
//               says why each one was picked — retrieval is mandatory, nothing is generated from
//               a short hardcoded list.
//   combine()   gives copy number `index` its own corner of the space: segment × angle × awareness
//               × objection × framework × platform × hook. The corner is stored with the copy, so
//               an outcome can be traced back to the combination that produced it.
//   clicheHits() turns the blacklist into a real guard: a blacklisted phrase in a copy is a
//               violation, and the copy is not stored.
//
// Platform numbers are advisory and change, so they are data with an override: set
// PLATFORM_RULES_JSON (a JSON object keyed by platform id, e.g. {"pr-instagram":{"note":"..."}})
// to adjust them without touching code.
import hooksData from "./data/hooks.json";
import anglesData from "./data/angles.json";
import frameworksData from "./data/frameworks.json";
import segmentsData from "./data/segments.json";
import objectionsData from "./data/objections.json";
import platformData from "./data/platform_rules.json";
import clicheData from "./data/cliche_blacklist.json";

export type HookItem = {
  id: string;
  category: string;
  text_ar: string;
  when_to_use: string;
  product_type: string;
  awareness_stage: string;
  source: string;
  when_it_wins?: string;
  when_it_backfires?: string;
  market?: string;
};

export type AngleItem = {
  id: string;
  name_ar: string;
  psychology_basis: string;
  mechanism: string;
  when_it_wins: string;
  when_it_backfires: string;
  example_ar: string;
  source: string;
};

export type FrameworkItem = {
  id: string;
  name: string;
  origin: string;
  structure_steps: string[];
  when_to_use: string;
  failure_modes: string;
  example_ar: string;
  when_it_wins?: string;
  market?: string;
};

export type SegmentItem = {
  id: string;
  name_ar: string;
  pains: string[];
  desires: string[];
  objections: string[];
  buying_triggers: string[];
  language_they_use: string[];
  best_channels: string[];
  source: string;
  when_it_wins?: string;
};

export type ObjectionItem = {
  id: string;
  objection_ar: string;
  root_fear: string;
  best_response_ar: string;
  proof_needed: string;
  where_to_place_in_funnel: string;
  source: string;
  when_it_wins?: string;
  when_it_backfires?: string;
  market?: string;
};

export type PlatformFormat = {
  format: string;
  optimal_length: string;
  first_3_seconds: string;
  structure: string;
  example_ar?: string;
};

export type PlatformItem = {
  id: string;
  platform_ar: string;
  source: string;
  formats: PlatformFormat[];
  writing_style?: string[];
  cta_allowed?: string[];
  prohibited?: string[];
  success_patterns?: string[];
  when_it_wins?: string;
  when_it_backfires?: string;
  policy_note?: string;
  market?: string;
  [key: string]: unknown;
};

export type ClicheItem = {
  id: string;
  cliche_ar: string;
  why_tired: string;
  alternative_ar: string;
  source: string;
  when_it_backfires?: string;
};

export const HOOKS = (hooksData as { items: HookItem[] }).items;
export const ANGLES = (anglesData as { items: AngleItem[] }).items;
export const FRAMEWORKS = (frameworksData as { items: FrameworkItem[] }).items;
export const SEGMENTS = (segmentsData as { items: SegmentItem[] }).items;
export const OBJECTIONS = (objectionsData as { items: ObjectionItem[] }).items;
export const PLATFORMS = (platformData as unknown as { platforms: PlatformItem[] }).platforms;
export const CLICHES = (clicheData as { items: ClicheItem[] }).items;

/** Counted from the files themselves, so a claim about the library is always the real number. */
export const LIBRARY = {
  hooks: HOOKS.length,
  angles: ANGLES.length,
  frameworks: FRAMEWORKS.length,
  segments: SEGMENTS.length,
  objections: OBJECTIONS.length,
  platforms: PLATFORMS.length,
  cliches: CLICHES.length,
  total: HOOKS.length + ANGLES.length + FRAMEWORKS.length + SEGMENTS.length + OBJECTIONS.length + PLATFORMS.length + CLICHES.length,
};

export const AWARENESS = ["unaware", "problem_aware", "solution_aware", "product_aware", "most_aware"] as const;
export type Awareness = (typeof AWARENESS)[number];

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);

function overlap(a: string, b: string): number {
  const A = new Set(words(a));
  const B = new Set(words(b));
  if (A.size === 0 || B.size === 0) return 0;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared += 1;
  return shared;
}

export type Weights = Record<string, number>;

/** The weight an entry earned from outcomes; an entry with no history counts as 1. */
export function weightOf(weights: Weights | undefined, key: string): number {
  const w = weights?.[key];
  return typeof w === "number" && Number.isFinite(w) ? w : 1;
}

export type Request = {
  product?: string;
  audience?: string;
  channel?: string;
  awareness?: string;
  /** Free text from the brand brain, used only to score fit. */
  extra?: string;
};

export type Scored<T> = { item: T; score: number; why: string };

export type Pools = {
  segments: SegmentItem[];
  angles: AngleItem[];
  frameworks: FrameworkItem[];
  objections: ObjectionItem[];
  hooks: Record<string, HookItem[]>;
  platform: PlatformItem | null;
  why: Record<string, string>;
  against: Request;
};

function rank<T extends { id: string }>(
  items: T[],
  text: (item: T) => string,
  haystack: string,
  weights: Weights | undefined,
  take: number,
): Scored<T>[] {
  return items
    .map((item) => {
      const fit = overlap(haystack, text(item));
      const earned = weightOf(weights, item.id);
      const why = [
        fit ? `${fit} كلمة مشتركة مع الطلب` : "",
        earned !== 1 ? `وزن ${earned.toFixed(2)} من نتائج سابقة` : "",
      ]
        .filter(Boolean)
        .join(" · ") || "افتراضي — مفيش مطابقة، دخل بالدوران";
      return { item, score: fit * 2 + earned, why };
    })
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id))
    .slice(0, Math.max(1, Math.min(take, items.length)));
}

/**
 * Mandatory retrieval. Everything the writer sees comes from here, and the answer carries the ids
 * that were used, so a batch can always say which part of the library it was written from.
 */
export function retrieve(request: Request, weights?: Weights, take = 24): Pools {
  const haystack = [request.product, request.audience, request.channel, request.awareness, request.extra]
    .filter(Boolean)
    .join(" ");

  const segments = rank(SEGMENTS, (s) => `${s.name_ar} ${s.pains.join(" ")} ${s.desires.join(" ")} ${s.language_they_use.join(" ")} ${s.best_channels.join(" ")}`, haystack, weights, take).map((s) => s.item);
  const angles = rank(ANGLES, (a) => `${a.name_ar} ${a.mechanism} ${a.when_it_wins}`, haystack, weights, take).map((s) => s.item);
  const frameworks = rank(FRAMEWORKS, (f) => `${f.name} ${f.when_to_use} ${f.structure_steps.join(" ")}`, haystack, weights, take).map((s) => s.item);
  const objections = rank(OBJECTIONS, (o) => `${o.objection_ar} ${o.root_fear} ${o.best_response_ar} ${o.proof_needed}`, haystack, weights, take).map((s) => s.item);

  // Hooks are grouped by awareness stage: a hook aimed at the wrong stage is noise.
  const hooks: Record<string, HookItem[]> = {};
  for (const stage of AWARENESS) {
    const inStage = HOOKS.filter((h) => h.awareness_stage === stage);
    const pool = inStage.length ? inStage : HOOKS;
    hooks[stage] = rank(pool, (h) => `${h.category} ${h.text_ar} ${h.when_to_use} ${h.product_type}`, haystack, weights, take).map((s) => s.item);
  }

  return {
    segments,
    angles,
    frameworks,
    objections,
    hooks,
    platform: platformFor(request.channel),
    why: {
      segments: `${segments.length} من ${LIBRARY.segments}`,
      angles: `${angles.length} من ${LIBRARY.angles}`,
      frameworks: `${frameworks.length} من ${LIBRARY.frameworks}`,
      objections: `${objections.length} من ${LIBRARY.objections}`,
      hooks: `${new Set(Object.values(hooks).flat().map((h) => h.id)).size} من ${LIBRARY.hooks}`,
      platform: request.channel ?? "generic",
    },
    against: request,
  };
}

/** The platform whose rules fit this channel; falls back to the first, and is data, not a constant. */
export function platformFor(channel: string | undefined): PlatformItem | null {
  const wanted = (channel ?? "").toLowerCase().trim();
  if (!wanted) return null;
  const alias: Record<string, string> = {
    instagram: "pr-instagram",
    "انستجرام": "pr-instagram",
    "إنستجرام": "pr-instagram",
    facebook: "pr-facebook",
    فيسبوك: "pr-facebook",
    tiktok: "pr-tiktok",
    تيك_توك: "pr-tiktok",
    "تيك توك": "pr-tiktok",
    whatsapp: "pr-whatsapp",
    واتساب: "pr-whatsapp",
    google: "pr-google",
    youtube: "pr-youtube",
    يوتيوب: "pr-youtube",
  };
  const id = alias[wanted];
  const found = id ? PLATFORMS.find((p) => p.id === id) : undefined;
  return found ?? PLATFORMS.find((p) => p.platform_ar === channel || p.id === wanted) ?? null;
}

/** Platform guidance with the env override applied: numbers are advisory, so they are settings. */
export function platformGuidance(channel: string | undefined, overridesJson?: string): { platform: PlatformItem | null; lines: string[] } {
  const platform = platformFor(channel);
  if (!platform) return { platform: null, lines: [] };
  let extra: Record<string, unknown> = {};
  const raw = overridesJson ?? (typeof process !== "undefined" ? process.env.PLATFORM_RULES_JSON : undefined);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const mine = parsed[platform.id];
      if (mine && typeof mine === "object") extra = mine as Record<string, unknown>;
    } catch {
      extra = {};
    }
  }
  const merged = { ...platform, ...extra } as PlatformItem;
  const lines: string[] = [];
  const format = merged.formats?.[0];
  if (format) {
    lines.push(`صيغة ${format.format}: الطول ${format.optimal_length} · أول ٣ ثواني: ${format.first_3_seconds} · البنية: ${format.structure}`);
  }
  const asText = (v: unknown): string => (Array.isArray(v) ? v.join(" · ") : typeof v === "string" ? v : "");
  const style = asText(merged.writing_style);
  if (style) lines.push(`أسلوب الكتابة: ${style}`);
  const banned = asText(merged.prohibited);
  if (banned) lines.push(`ممنوع: ${banned}`);
  const cta = asText(merged.cta_allowed);
  if (cta) lines.push(`الـCTA المسموح: ${cta}`);
  return { platform: merged, lines };
}

export type Combo = {
  key: string;
  segment: SegmentItem;
  angle: AngleItem;
  awareness: Awareness;
  objection: ObjectionItem;
  framework: FrameworkItem;
  hook: HookItem;
  platform: PlatformItem | null;
  format: PlatformFormat | null;
};

/**
 * Copy number `index` gets its own corner. The strides are different per dimension so neighbouring
 * copies differ in several dimensions at once, and the pools are the retrieved ones, so the corner
 * is both varied and relevant.
 */
export function combine(pools: Pools, index: number): Combo {
  const pick = <T>(list: T[], step: number): T => list[(index * step + Math.floor(index / Math.max(1, list.length))) % list.length]!;
  const awareness = AWARENESS[index % AWARENESS.length]!;
  const hookPool = pools.hooks[awareness]?.length ? pools.hooks[awareness]! : HOOKS;
  const segment = pick(pools.segments.length ? pools.segments : SEGMENTS, 1);
  const angle = pick(pools.angles.length ? pools.angles : ANGLES, 5);
  const framework = pick(pools.frameworks.length ? pools.frameworks : FRAMEWORKS, 3);
  const objection = pick(pools.objections.length ? pools.objections : OBJECTIONS, 7);
  const hook = pick(hookPool, 11);
  const platform = pools.platform;
  const format = platform?.formats?.length ? platform.formats[index % platform.formats.length]! : null;
  return {
    key: `${segment.id}×${angle.id}×${awareness}×${objection.id}×${framework.id}×${hook.id}×${format?.format ?? "generic"}`,
    segment,
    angle,
    awareness,
    objection,
    framework,
    hook,
    platform,
    format,
  };
}

/** Arabic is written several ways; a cliché has to be caught however it is spelled. */
export function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const NORMALIZED_CLICHES = CLICHES.map((c) => ({ item: c, norm: normalizeArabic(c.cliche_ar) })).filter((c) => c.norm.length >= 5);

/** Levenshtein distance, bounded: once it passes `max` the answer is only "more than max". */
function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  const prev = new Array<number>(b.length + 1);
  const cur = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    cur[0] = i;
    let rowMin = cur[0]!;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (cur[j]! < rowMin) rowMin = cur[j]!;
    }
    if (rowMin > max) return false;
    for (let j = 0; j <= b.length; j += 1) prev[j] = cur[j]!;
  }
  return prev[b.length]! <= max;
}

/**
 * Every blacklisted phrase in this text, matched on the normalised form and with a two-letter
 * tolerance, because a cliché spelled with a different hamza or a missing letter is the same
 * cliché. One hit is a violation, and the copy is repaired or not stored.
 */
export function clicheHits(text: string): ClicheItem[] {
  const norm = ` ${normalizeArabic(text)} `;
  const words = norm.trim().split(" ").filter(Boolean);
  const hits: ClicheItem[] = [];
  for (const { item, norm: phrase } of NORMALIZED_CLICHES) {
    if (norm.includes(phrase)) {
      hits.push(item);
      continue;
    }
    const parts = phrase.split(" ").filter(Boolean);
    // A short phrase is too easy to reach with two edits, so fuzzy matching only applies to phrases
    // long enough that a two-letter difference is still the same phrase.
    if (!parts.length || phrase.length < 10) continue;
    // Cheap prefilter: a phrase whose distinctive words are all absent cannot be a near match, and
    // skipping it here keeps the edit-distance scan off the CPU path.
    const distinctive = parts.filter((w) => w.length >= 4);
    if (distinctive.length && !distinctive.some((w) => norm.includes(w.slice(0, Math.max(3, w.length - 1))))) continue;
    const width = parts.length;
    for (let i = 0; i + width <= words.length; i += 1) {
      const window = words.slice(i, i + width).join(" ");
      if (within(window, phrase, 2)) {
        hits.push(item);
        break;
      }
    }
  }
  return hits;
}
