// The half of the evidence pack that touches the network.
//
// Kept apart from `evidence.ts` so the rules stay pure and testable: this file only fetches, and
// every fetch is injected, so a test can hand it a fake page and a fake search instead of a socket.
// A fetch that fails becomes a gap carrying the reason the network gave — never a retry that hides
// it, and never a substitute value.

import { searchWeb, type SearchOutcome } from "../analyze/search";
import { auditSite, parseHtml } from "../analyze/site";
import { profileFromPage, type CompetitorProfile } from "../competitors/profile";
import {
  marketQueries,
  mergePacks,
  packFromCompetitorPages,
  packFromSearch,
  type EvidencePack,
  type MarketInputs,
} from "./evidence";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export type EvidenceDeps = {
  search: (query: string) => Promise<SearchOutcome>;
  fetchPage: (url: string) => Promise<string>;
};

function reason(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).slice(0, 160);
}

export const defaultEvidenceDeps: EvidenceDeps = {
  search: (query) => searchWeb(query, { limit: 5 }),
  fetchPage: async (url) => {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,*/*" }, redirect: "follow" });
    if (!res.ok) throw new Error(`الصفحة رجّعت ${res.status}`);
    return res.text();
  },
};

/**
 * Every query is asked, and each one that comes back empty keeps its own reason. One query failing
 * does not cancel the others: a pack with four answers and one named hole is worth more than none.
 */
export async function collectMarketEvidence(
  input: MarketInputs,
  deps: EvidenceDeps = defaultEvidenceDeps,
): Promise<EvidencePack> {
  const outcomes: SearchOutcome[] = [];
  for (const query of marketQueries(input)) {
    try {
      outcomes.push(await deps.search(query));
    } catch (err) {
      outcomes.push({ query, provider: "duckduckgo", results: [], error: `search_threw: ${reason(err)}` });
    }
  }
  return packFromSearch(outcomes);
}

/** Each competitor page the brand brain names, read for what it states and what it leaves out. */
export async function collectCompetitorEvidence(
  urls: string[],
  deps: EvidenceDeps = defaultEvidenceDeps,
): Promise<EvidencePack> {
  const pages: Array<{ url: string; profile: CompetitorProfile }> = [];
  const failed: Array<{ url: string; reason: string }> = [];
  for (const raw of urls.slice(0, 6)) {
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const html = await deps.fetchPage(url);
      const facts = parseHtml(html, url);
      pages.push({ url, profile: profileFromPage(auditSite(facts).facts) });
    } catch (err) {
      failed.push({ url, reason: reason(err) });
    }
  }
  return packFromCompetitorPages(pages, failed);
}

/** What the market stage reads: the search answers, then the competitor pages, in one pack. */
export async function collectStageEvidence(
  input: MarketInputs,
  competitorUrls: string[],
  deps: EvidenceDeps = defaultEvidenceDeps,
): Promise<EvidencePack> {
  const market = await collectMarketEvidence(input, deps);
  if (competitorUrls.length === 0) {
    return mergePacks(market, {
      lines: [],
      gaps: [{ what: "صفحات المنافسين", reason: "البراند برين مفيهوش لينك منافس واحد، فمفيش صفحة تتقري" }],
    });
  }
  const competitors = await collectCompetitorEvidence(competitorUrls, deps);
  return mergePacks(market, competitors);
}
