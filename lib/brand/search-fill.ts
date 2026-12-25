// Turning search results into brain fields — with the rule that a snippet is evidence of a
// page, not of a market.
//
// What a search can honestly support:
//   - who competes for the same query, and what they say about themselves (their own page);
//   - what people search for, in the words the results use;
//   - the objections and pains a market talks about, quoted from what those pages print.
// What it cannot: market size, growth, or a persona's age. Those stay MISSING and named.
import type { SearchOutcome } from "../analyze/search";
import type { BrandProposal } from "./autofill";

const NOT_FOUND = "مش موجود في نتايج البحث";

/** Competitor rows from results whose titles look like shops selling the same thing. */
export function competitorsFrom(outcomes: SearchOutcome[], brand: string): Array<Record<string, string>> {
  const self = brand.trim().toLowerCase();
  const seen = new Set<string>();
  const rows: Array<Record<string, string>> = [];
  for (const outcome of outcomes) {
    for (const result of outcome.results) {
      let host = "";
      try {
        host = new URL(result.url).hostname.replace(/^www\./, "");
      } catch {
        continue;
      }
      if (!host || seen.has(host)) continue;
      if (self && (host.includes(self.toLowerCase()) || result.title.toLowerCase().includes(self))) continue;
      // A marketplace listing or a blog post is not a competitor's own store.
      // A review site, a blog or a social post is not a store competing for the same buyer.
      if (/wikipedia|facebook|youtube|instagram|tiktok|medium\.com|blogspot|reddit|quora|review|blog|news/.test(host)) continue;
      if (/مراجعة|رأي|تجربة|أفضل \d|blog|review/i.test(result.title)) continue;
      seen.add(host);
      rows.push({ name: result.title || host, url: result.url, messaging: result.snippet });
      if (rows.length >= 5) break;
    }
    if (rows.length >= 5) break;
  }
  return rows;
}

/**
 * The proposals a search supports. Every one carries the snippet and the URL it came from; the
 * ones the search cannot answer are returned as MISSING so the gap keeps its name.
 */
export function fillPlanFromSearch(outcomes: SearchOutcome[], opts: { brand: string; product: string | null }): BrandProposal[] {
  const proposals: BrandProposal[] = [];
  const answered = outcomes.filter((o) => o.results.length > 0);

  const competitors = competitorsFrom(outcomes, opts.brand);
  if (competitors.length) {
    proposals.push({
      field: "competitors.competitors",
      value: JSON.stringify(competitors),
      tag: "FACT",
      sourceUrl: competitors[0]!.url ?? null,
      quote: competitors[0]!.messaging ?? null,
      missingReason: null,
    });
  } else {
    proposals.push({ field: "competitors.competitors", value: "", tag: "MISSING", sourceUrl: null, quote: null, missingReason: NOT_FOUND });
  }

  // What people search for: the queries that came back with results, in the results' own words.
  const intentLines = answered
    .map((o) => {
      const first = o.results[0]!;
      return `${o.query} → ${first.title}${first.snippet ? ` — «${first.snippet.slice(0, 120)}»` : ""}`;
    })
    .slice(0, 5);
  if (intentLines.length) {
    const firstOutcome = answered[0]!;
    proposals.push({
      field: "market.search_intent",
      value: intentLines.join("\n"),
      tag: "INFERENCE",
      sourceUrl: firstOutcome.results[0]!.url,
      quote: firstOutcome.results[0]!.snippet || firstOutcome.results[0]!.title,
      missingReason: null,
    });
  } else {
    proposals.push({ field: "market.search_intent", value: "", tag: "MISSING", sourceUrl: null, quote: null, missingReason: NOT_FOUND });
  }

  // Pains and objections: only what a result actually complains about.
  const complaint = outcomes
    .flatMap((o) => o.results.map((r) => ({ ...r, query: o.query })))
    .filter((r) => /مشكل|شكوى|عيوب|سيء|بطيء|مقلد|رديء|مش بيت|مرتجع|مش زي/.test(`${r.title} ${r.snippet}`));
  if (complaint.length) {
    const first = complaint[0]!;
    proposals.push({
      field: "audience.pains",
      value: complaint.map((c) => `«${(c.snippet || c.title).slice(0, 160)}» — ${c.url}`).slice(0, 5).join("\n"),
      tag: "FACT",
      sourceUrl: first.url,
      quote: first.snippet || first.title,
      missingReason: null,
    });
  } else {
    proposals.push({ field: "audience.pains", value: "", tag: "MISSING", sourceUrl: null, quote: null, missingReason: "مفيش نتيجة بتتكلم عن مشاكل — الفراغ أصدق من اختراع وجع" });
  }

  // Persona, demand and market size are not in a snippet.
  for (const field of ["audience.persona", "market.demand", "market.trends"]) {
    proposals.push({ field, value: "", tag: "MISSING", sourceUrl: null, quote: null, missingReason: "نتايج البحث مش دليل على حجم السوق ولا على بيرسونا — محتاج بيانات من المالك" });
  }

  return proposals;
}
