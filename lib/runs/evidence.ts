// What the market stage is allowed to know from outside the brand brain.
//
// The spec's market item asks for market size, demand, competitors, strengths and weaknesses. None
// of that lives in the brand brain, and a model asked for it without evidence writes a plausible
// number. So the stage gets a pack instead: what a search actually returned, and what each
// competitor's own page actually says — every line carrying the URL it came from, and every hole
// named with the reason it is a hole.
//
// The pack never fills a hole. A query that returned nothing is a gap, not an estimate; a page that
// did not print its prices is a gap, not a guess. That is the entire point of it existing.
//
// Everything here is a pure function over what the network returned, so the rules can be tested
// without a network.

import type { SearchOutcome } from "../analyze/search";
import type { CompetitorProfile } from "../competitors/profile";

export type EvidenceLine = {
  /** Where the sentence came from: the page's URL, never a bare claim. */
  source: string;
  /** The words on the page, when there are any. */
  quote: string | null;
  text: string;
  certainty: "FACT" | "INFERENCE";
};

export type EvidenceGap = { what: string; reason: string };

export type EvidencePack = { lines: EvidenceLine[]; gaps: EvidenceGap[] };

/** A prompt is not a crawl: past this many lines the rest is named as left out, not silently cut. */
export const EVIDENCE_LINE_CAP = 40;

/** The one stage the pack is built for: the market research director, whose order asks for the outside world. */
export const EVIDENCE_STAGE = "agent_8";

/** Off unless someone switches it on. With it off the stage reads exactly what it read before. */
export function evidenceEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.STAGE_EVIDENCE === "on";
}

export type MarketInputs = { brand: string; product: string; category: string; country: string };

type BrainField = { field: string; value: unknown };

function asText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function firstItemName(value: unknown): string {
  if (!Array.isArray(value)) return "";
  for (const item of value) {
    if (typeof item === "string" && item.trim()) return item.trim();
    if (item && typeof item === "object") {
      const name = asText((item as Record<string, unknown>).name);
      if (name) return name;
    }
  }
  return "";
}

function fieldValue(brain: BrainField[], field: string): unknown {
  const found = brain.find((entry) => entry.field === field);
  return found ? found.value : undefined;
}

/**
 * The four values the queries are built from, each read from the brand brain field that owns it.
 * A missing one stays empty: the query then simply does not carry it, instead of carrying a guess.
 */
export function marketInputsFromBrain(brain: BrainField[]): MarketInputs {
  const brand = asText(fieldValue(brain, "company.brand_name"));
  const products = fieldValue(brain, "products.products");
  const product = firstItemName(products) || brand;
  return {
    brand,
    product,
    category: asText(fieldValue(brain, "company.category")),
    country: asText(fieldValue(brain, "company.country")),
  };
}

/** Competitor pages the brand brain already names. Nothing is discovered, only read. */
export function competitorUrlsFromBrain(brain: BrainField[], limit = 6): string[] {
  const urls: string[] = [];
  for (const field of brain) {
    if (!field.field.startsWith("competitors.")) continue;
    const value = field.value;
    const items: unknown[] = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[\s,،;]+/) : [];
    for (const item of items) {
      const candidate =
        typeof item === "string" ? item : item && typeof item === "object" ? asText((item as Record<string, unknown>).url) : "";
      const trimmed = candidate.trim();
      if (/^https?:\/\//i.test(trimmed) && !urls.includes(trimmed)) urls.push(trimmed);
      if (urls.length >= limit) return urls;
    }
  }
  return urls;
}

/** The questions the market stage needs answered, built only from values the owner typed. */
export function marketQueries(input: MarketInputs): string[] {
  const product = (input.product || input.brand).trim();
  if (!product) return [];
  const category = (input.category || product).trim();
  const place = input.country.trim() ? ` ${input.country.trim()}` : "";
  const queries = [
    `${product} سعر${place}`,
    `${category} منافسين${place}`,
    `${product} تجربة رأي${place}`,
    `${product} شكاوى مشاكل${place}`,
    `${category} حجم السوق${place}`,
  ];
  return [...new Set(queries.map((query) => query.replace(/\s+/g, " ").trim()).filter((query) => query.length > 3))];
}

/**
 * What one search answered. A result is a FACT about the page that printed it, with the page's URL
 * as its source and its snippet as the quote; a result with no snippet is an INFERENCE from a title,
 * said so. A query that answered nothing is a gap that repeats the provider's own reason.
 */
export function packFromSearch(outcomes: SearchOutcome[]): EvidencePack {
  const lines: EvidenceLine[] = [];
  const gaps: EvidenceGap[] = [];
  for (const outcome of outcomes) {
    if (!outcome.results.length) {
      const tried = outcome.tried && outcome.tried.length ? ` · جرّب: ${outcome.tried.join(" · ")}` : "";
      gaps.push({
        what: `بحث «${outcome.query}»`,
        reason: `${outcome.error ?? "المزوّد رجّع صفر نتيجة"} (${outcome.provider})${tried}`,
      });
      continue;
    }
    for (const result of outcome.results) {
      const title = result.title.trim();
      const snippet = result.snippet.trim();
      if (!snippet) {
        if (!title) continue;
        lines.push({ source: result.url, quote: null, text: `${title} (العنوان بس — الصفحة مفيهاش مقتطف)`, certainty: "INFERENCE" });
        continue;
      }
      lines.push({
        source: result.url,
        quote: snippet.slice(0, 300),
        text: `${title || result.url} — ${snippet.slice(0, 300)}`,
        certainty: "FACT",
      });
    }
  }
  return { lines, gaps };
}

/** One competitor page, as read: what it states is a line, what it does not state is a gap. */
export function packFromCompetitorPages(
  pages: Array<{ url: string; profile: CompetitorProfile }>,
  failed: Array<{ url: string; reason: string }> = [],
): EvidencePack {
  const lines: EvidenceLine[] = [];
  const gaps: EvidenceGap[] = [];
  for (const page of pages) {
    for (const field of page.profile.fields) {
      if (field.certainty === "UNSURE") {
        gaps.push({ what: `${page.profile.website}: ${field.key}`, reason: "الصفحة مش بتقولها" });
        continue;
      }
      lines.push({
        source: page.url,
        quote: field.quote,
        text: `${page.profile.website} · ${field.key}: ${field.value}`,
        certainty: field.certainty,
      });
    }
    for (const item of page.profile.unsure) gaps.push({ what: `${page.profile.website}: ${item}`, reason: "مش ظاهر على الصفحة" });
  }
  for (const failure of failed) gaps.push({ what: `صفحة ${failure.url}`, reason: failure.reason });
  return { lines, gaps };
}

export function mergePacks(...packs: EvidencePack[]): EvidencePack {
  const lines: EvidenceLine[] = [];
  const gaps: EvidenceGap[] = [];
  const seen = new Set<string>();
  for (const pack of packs) {
    for (const line of pack.lines) {
      const key = `${line.source}|${line.text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push(line);
    }
    for (const gap of pack.gaps) {
      if (gaps.some((existing) => existing.what === gap.what && existing.reason === gap.reason)) continue;
      gaps.push(gap);
    }
  }
  return { lines, gaps };
}

export function packIsEmpty(pack: EvidencePack | undefined | null): boolean {
  return !pack || (pack.lines.length === 0 && pack.gaps.length === 0);
}

/**
 * The block the stage reads. Empty when there is nothing to say, so a stage with the gate on but no
 * evidence is not handed an empty promise of evidence.
 */
export function evidenceBlock(pack: EvidencePack | undefined | null): string[] {
  if (packIsEmpty(pack)) return [];
  const kept = pack!.lines.slice(0, EVIDENCE_LINE_CAP);
  const gaps = [...pack!.gaps];
  if (pack!.lines.length > kept.length) {
    gaps.push({
      what: `باقي نتائج البحث (${pack!.lines.length - kept.length} سطر)`,
      reason: `اتقصّ عند ${EVIDENCE_LINE_CAP} سطر عشان البرومت يفضل مقروء — مش لأنه مش موجود`,
    });
  }
  const lines: string[] = [
    "",
    "دليل من الخارج — اتجمّع قبل المرحلة دي من صفحات حقيقية، وكل سطر بمصدره:",
    ...kept.map(
      (line) => `- [${line.certainty}] ${line.text} — المصدر: ${line.source}${line.quote ? ` — «${line.quote}»` : ""}`,
    ),
  ];
  if (gaps.length) {
    lines.push("", "اللي الدليل مش مغطّيه — ده بيروح missing_information باسمه وسببه:");
    lines.push(...gaps.map((gap) => `- ${gap.what}: ${gap.reason}`));
  }
  lines.push(
    "",
    "قاعدة الدليل: ممنوع تكتب رقم أو ادعاء سوقي مش في السطور اللي فوق. اللي مش موجود يروح missing_information باسمه والسبب، وممنوع تكملة الرقم من معرفتك.",
    "الدليل ده مش براند برين: مايتحولش لـbrand_brain_updates غير لو الصفحة نفسها هي المصدر، وتكتب المصدر معاه.",
  );
  return lines;
}
