// Retrieval before generation: pick the corpus entries that fit this product, audience and channel.
//
// The owner's rule is that nothing is generated without retrieval, and the answer says what was
// retrieved. So a request carries what is known about the product and the audience, and this
// scores every entry in the corpus against it: matching words in the entry's own text, the hook
// that fits the awareness stage, and the weight an entry has earned from outcomes. What comes back
// is a short list with a reason per item, not the whole corpus dumped into a prompt.
import { ANGLES, FRAMEWORKS, HOOK_TYPES, OBJECTIONS, PLATFORM_RULES, SEGMENTS } from "./copy";

export type Request = { product?: string; audience?: string; channel?: string; awareness?: string };
export type Scored<T> = { item: T; score: number; why: string };
export type Weights = Record<string, number>;

const words = (text: string): string[] =>
  text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 2);

function overlap(a: string, b: string): number {
  const A = new Set(words(a));
  const B = new Set(words(b));
  if (A.size === 0 || B.size === 0) return 0;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared += 1;
  return shared;
}

/** A hook aimed at the wrong awareness stage is noise, so the stage narrows the candidates. */
const HOOKS_BY_AWARENESS: Record<string, string[]> = {
  unaware: ["curiosity", "story"],
  problem_aware: ["question", "story", "warning"],
  solution_aware: ["comparison", "objection", "social_proof"],
  product_aware: ["objection", "social_proof", "scarcity"],
  most_aware: ["scarcity", "warning"],
};

/** The weight an entry earned from outcomes; an entry with no history scores 1. */
export function weightOf(weights: Weights | undefined, key: string): number {
  const w = weights?.[key];
  return typeof w === "number" && Number.isFinite(w) ? w : 1;
}

export type Retrieved = {
  frameworks: Scored<{ key: string; title: string }>[];
  hooks: Scored<{ key: string; title: string }>[];
  angles: Scored<{ key: string; title: string }>[];
  segments: Scored<{ key: string; title: string }>[];
  objections: Scored<{ key: string; objection: string }>[];
  platform: string[];
  against: Request;
};

export function retrieve(request: Request, weights?: Weights, take = 3): Retrieved {
  const haystack = [request.product, request.audience, request.awareness].filter(Boolean).join(" ");
  const channel = request.channel ? request.channel.toLowerCase() : "";
  const allowedHooks = request.awareness ? HOOKS_BY_AWARENESS[request.awareness] ?? [] : [];

  const score = <T extends { key: string }>(items: T[], text: (i: T) => string): Scored<T>[] =>
    items
      .map((item) => {
        const fit = overlap(haystack, text(item));
        const earned = weightOf(weights, item.key);
        const stage = allowedHooks.includes(item.key) ? 2 : 0;
        const why = [fit ? `${fit} كلمة مشتركة مع الطلب` : "", stage ? "مناسب لمرحلة الوعي" : "", earned !== 1 ? `وزن ${earned.toFixed(2)} من نتائج سابقة` : ""].filter(Boolean).join(" · ") || "افتراضي — مفيش مطابقة";
        return { item, score: fit + stage + earned, why };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, take);

  return {
    frameworks: score(FRAMEWORKS, (f) => `${f.title} ${f.when} ${f.structure.join(" ")}`).map((s) => ({ item: { key: s.item.key, title: s.item.title }, score: s.score, why: s.why })),
    hooks: score(HOOK_TYPES, (h) => `${h.title} ${h.shape} ${h.when}`).map((s) => ({ item: { key: s.item.key, title: s.item.title }, score: s.score, why: s.why })),
    angles: score(ANGLES, (a) => `${a.title} ${a.driver}`).map((s) => ({ item: { key: s.item.key, title: s.item.title }, score: s.score, why: s.why })),
    segments: score(SEGMENTS, (s) => `${s.title} ${s.pain} ${s.desire}`).map((s) => ({ item: { key: s.item.key, title: s.item.title }, score: s.score, why: s.why })),
    objections: score(OBJECTIONS, (o) => `${o.objection} ${o.answer}`).map((s) => ({ item: { key: s.item.key, objection: s.item.objection }, score: s.score, why: s.why })),
    platform: channel ? (PLATFORM_RULES.find((p) => p.key === channel)?.rules ?? []) : [],
    against: request,
  };
}

/**
 * The learning step: an outcome nudges the weight of every entry the copy was written from. A win
 * moves them up, a loss moves them down, bounded to 0.2–3 so one lucky week cannot lock the whole
 * corpus into a single combination.
 */
export function applyOutcome(weights: Weights, keys: string[], outcome: "win" | "loss", step = 0.15): Weights {
  const next: Weights = { ...weights };
  for (const key of keys) {
    const current = weightOf(weights, key);
    const moved = outcome === "win" ? current + step : current - step;
    next[key] = Math.min(3, Math.max(0.2, Math.round(moved * 100) / 100));
  }
  return next;
}
