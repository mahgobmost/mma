import { classifyBraveStatus } from "./brave-guard";
// Web search, as a source of evidence for the brain — never as a source of imagination.
//
// Two adapters behind one call. Brave when `BRAVE_API_KEY` is set (its free tier is the plan),
// and DuckDuckGo's public HTML endpoint otherwise, so the feature works before a key exists
// and keeps working after one is added. Both return the same shape: title, url, snippet.
//
// Nothing here decides what a result means. A snippet is what a page says about itself, which
// is exactly enough to fill a competitor row or to name what people search for — and not
// enough to claim a market size.
export type SearchResult = {
  title: string;
  url: string;
  snippet: string;
};

export type SearchProvider = "tavily" | "serper" | "brave" | "duckduckgo" | "duckduckgo_lite" | "bing_rss";

export type SearchOutcome = {
  query: string;
  provider: SearchProvider;
  /** True when this answer came from a provider that needs no key. */
  fallback?: boolean;
  /** Every provider that was tried, in order, with why it did not answer. */
  tried?: string[];
  results: SearchResult[];
  /** Set when the provider answered with an error or a block. The caller names it, not hides it. */
  error?: string;
};


/** Sites that answer about the word, not about the product: time, definitions, encyclopedias. */
const OFF_TOPIC_DOMAINS = [
  "time.is", "analogueclock.com", "timeanddate.com", "vclock.com", "v-clock.com", "clocktab.com",
  "wikipedia.org", "wiktionary.org", "dictionary.cambridge.org", "almaany.com", "mo3jam.com",
  "youtube.com", "facebook.com", "pinterest.com", "quora.com",
];

/** The words that must appear somewhere in a result for it to be about the query at all. */
export function coreTerms(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 2 && !["سعر", "افضل", "أفضل", "مصر", "buy", "best", "price", "egypt"].includes(w));
}

/**
 * A result counts as relevant when a core term of the query appears in its title, snippet or URL.
 * A result about the word rather than the thing is not relevant, however well it matches.
 */
export function isRelevant(result: SearchResult, terms: string[]): boolean {
  if (!terms.length) return true;
  const domain = (() => {
    try {
      return new URL(result.url).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  if (OFF_TOPIC_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`))) return false;
  if (/(^|[.-])(clock|timer|alarm|time|timezone)([.-]|$)/i.test(domain)) return false;
  const haystack = `${result.title} ${result.snippet} ${result.url}`.toLowerCase();
  const hits = terms.filter((t) => haystack.includes(t)).length;
  return hits >= Math.min(2, terms.length);
}

/** Fewer than this many relevant results is not evidence, it is noise with a source attached. */
export const MIN_RELEVANT = 3;

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const stripTags = (html: string): string =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const TIMEOUT_MS = 6000;

/** A timeout that some runtimes do not have must not take the whole call down. */
function timeoutSignal(ms: number): AbortSignal | undefined {
  try {
    return typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(ms) : undefined;
  } catch {
    return undefined;
  }
}

async function brave(query: string, limit: number, key: string): Promise<SearchOutcome> {
  const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${limit}`;
  const res = await fetch(url, { headers: { accept: "application/json", "x-subscription-token": key }, signal: timeoutSignal(TIMEOUT_MS) });
  if (!res.ok) {
    // A refused key is named, not turned into an empty result set: an empty market read as a
    // real one is worse than a search that says it never ran.
    const verdict = classifyBraveStatus(res.status);
    return { query, provider: "brave", results: [], error: `brave_${res.status}:${verdict.code}:${verdict.message}` };
  }
  const data = (await res.json()) as { web?: { results?: Array<{ title?: string; url?: string; description?: string }> } };
  const results = (data.web?.results ?? [])
    .map((r) => ({ title: stripTags(r.title ?? ""), url: r.url ?? "", snippet: stripTags(r.description ?? "") }))
    .filter((r) => r.url)
    .slice(0, limit);
  return { query, provider: "brave", results };
}

/** Tavily answers JSON with a key and no card; it is the first choice when its key is set. */
async function tavily(query: string, limit: number, key: string): Promise<SearchOutcome> {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, max_results: limit, search_depth: "basic", include_answer: false }),
    signal: timeoutSignal(TIMEOUT_MS),
  });
  if (!res.ok) return { query, provider: "tavily", results: [], error: `tavily_${res.status}` };
  const data = (await res.json()) as { results?: Array<{ title?: string; url?: string; content?: string }> };
  const results = (data.results ?? [])
    .map((r) => ({ title: stripTags(r.title ?? ""), url: r.url ?? "", snippet: stripTags(r.content ?? "") }))
    .filter((r) => r.url.startsWith("http"))
    .slice(0, limit);
  return { query, provider: "tavily", results };
}

/** Serper answers Google results as JSON. Kept ready for the day Tavily's free credits run out. */
async function serper(query: string, limit: number, key: string): Promise<SearchOutcome> {
  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: { "content-type": "application/json", "X-API-KEY": key },
    body: JSON.stringify({ q: query, num: limit, gl: "eg", hl: "ar" }),
    signal: timeoutSignal(TIMEOUT_MS),
  });
  if (!res.ok) return { query, provider: "serper", results: [], error: `serper_${res.status}` };
  const data = (await res.json()) as { organic?: Array<{ title?: string; link?: string; snippet?: string }> };
  const results = (data.organic ?? [])
    .map((r) => ({ title: stripTags(r.title ?? ""), url: r.link ?? "", snippet: stripTags(r.snippet ?? "") }))
    .filter((r) => r.url.startsWith("http"))
    .slice(0, limit);
  return { query, provider: "serper", results };
}

async function duckduckgo(query: string, limit: number): Promise<SearchOutcome> {
  const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
    headers: { "user-agent": UA, accept: "text/html" },
    signal: timeoutSignal(TIMEOUT_MS),
  });
  if (!res.ok) return { query, provider: "duckduckgo", results: [], error: `ddg_${res.status}` };
  const html = await res.text();
  const results: SearchResult[] = [];
  const blocks = html.split(/<div class="result[^"]*"/).slice(1);
  for (const block of blocks) {
    const link = block.match(/href="([^"]+)"/);
    const title = block.match(/class="result__a"[^>]*>([\s\S]*?)<\/a>/);
    const snippet = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/);
    const rawUrl = link?.[1] ?? "";
    // DuckDuckGo wraps links in a redirect; the real target is in the `uddg` parameter.
    const decoded = (() => {
      const match = rawUrl.match(/uddg=([^&]+)/);
      if (!match?.[1]) return rawUrl;
      try {
        return decodeURIComponent(match[1]);
      } catch {
        return rawUrl;
      }
    })();
    if (!decoded.startsWith("http")) continue;
    results.push({
      title: stripTags(title?.[1] ?? ""),
      url: decoded,
      snippet: stripTags(snippet?.[1] ?? ""),
    });
    if (results.length >= limit) break;
  }
  return { query, provider: "duckduckgo", results };
}


/** A page that asks to prove you are human is a block, not an empty result set. */
const BLOCK_MARKERS = [/captcha/i, /are you a robot/i, /unusual traffic/i, /verify you are human/i];
const looksBlocked = (html: string): boolean => BLOCK_MARKERS.some((m) => m.test(html));

/** DuckDuckGo's lite page: one table row per result, and it answers when the html page does not. */
async function duckduckgoLite(query: string, limit: number): Promise<SearchOutcome> {
  const res = await fetch(`https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`, {
    headers: { "user-agent": UA, accept: "text/html" },
    signal: timeoutSignal(TIMEOUT_MS),
  });
  const html = await res.text();
  if (!res.ok) return { query, provider: "duckduckgo_lite", results: [], error: `ddg_lite_${res.status}` };
  if (looksBlocked(html)) return { query, provider: "duckduckgo_lite", results: [], error: "blocked:ddg_lite:captcha" };

  const results: SearchResult[] = [];
  const rows = html.split(/<tr>/i).slice(1);
  for (const row of rows) {
    const link = row.match(/<a[^>]+class="result-link"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    const rawHref = link?.[1] ?? "";
    if (!rawHref) continue;
    const snippetMatch = row.match(/class="result-snippet"[^>]*>([\s\S]*?)<\/td>/i);
    const wrapped = rawHref.match(/uddg=([^&]+)/)?.[1];
    let decoded = rawHref;
    if (wrapped) {
      try {
        decoded = decodeURIComponent(wrapped);
      } catch {
        decoded = rawHref;
      }
    }
    if (!decoded.startsWith("http")) continue;
    results.push({ title: stripTags(link?.[2] ?? ""), url: decoded, snippet: stripTags(snippetMatch?.[1] ?? "") });
    if (results.length >= limit) break;
  }
  return { query, provider: "duckduckgo_lite", results };
}

/** Bing answers an RSS feed for a query, which is a page of results without a browser. */
async function bingRss(query: string, limit: number): Promise<SearchOutcome> {
  const res = await fetch(`https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss&count=${limit}`, {
    headers: { "user-agent": UA, accept: "application/rss+xml, application/xml, text/xml" },
    signal: timeoutSignal(TIMEOUT_MS),
  });
  const text = await res.text();
  if (!res.ok) return { query, provider: "bing_rss", results: [], error: `bing_${res.status}` };
  if (looksBlocked(text)) return { query, provider: "bing_rss", results: [], error: "blocked:bing:captcha" };
  if (!/<rss|<channel/i.test(text)) return { query, provider: "bing_rss", results: [], error: "blocked:bing:no_feed" };

  const items = text.split(/<item>/i).slice(1);
  const results: SearchResult[] = [];
  for (const item of items) {
    const title = item.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "";
    const link = item.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? "";
    const desc = item.match(/<description>([\s\S]*?)<\/description>/i)?.[1] ?? "";
    const url = stripTags(link);
    if (!url.startsWith("http")) continue;
    results.push({ title: stripTags(title.replace(/<!\[CDATA\[|\]\]>/g, "")), url, snippet: stripTags(desc.replace(/<!\[CDATA\[|\]\]>/g, "")) });
    if (results.length >= limit) break;
  }
  return { query, provider: "bing_rss", results };
}

/** One query, best available provider. `key` is a parameter so tests never read the environment. */
export async function searchWeb(query: string, opts: { limit?: number; key?: string | null; tavilyKey?: string | null; serperKey?: string | null } = {}): Promise<SearchOutcome> {
  const limit = Math.max(1, Math.min(10, opts.limit ?? 5));
  const key = (opts.key ?? process.env.BRAVE_API_KEY ?? "").trim();
  const tavilyKey = (opts.tavilyKey ?? process.env.TAVILY_API_KEY ?? "").trim();
  const serperKey = (opts.serperKey ?? process.env.SERPER_API_KEY ?? "").trim();
  const terms = coreTerms(query);
  const tried: string[] = [];

  // Tavily first when its key exists: it answers Arabic queries and needs no card. Then Serper,
  // then Brave, then the keyless providers. The first one with enough relevant results is named.
  for (const keyed of [
    { name: "tavily", run: tavily, k: tavilyKey },
    { name: "serper", run: serper, k: serperKey },
  ]) {
    if (!keyed.k) continue;
    try {
      const outcome = await keyed.run(query, limit, keyed.k);
      const relevant = outcome.results.filter((r) => isRelevant(r, terms));
      if (relevant.length >= MIN_RELEVANT) return { ...outcome, results: relevant, tried };
      tried.push(`${keyed.name}_${relevant.length}_relevant_of_${outcome.results.length}${outcome.error ? `:${outcome.error}` : ""}`);
    } catch (err) {
      tried.push(`${keyed.name}_threw:${(err instanceof Error ? err.message : String(err)).slice(0, 60)}`);
    }
  }

  if (key) {
    try {
      const braveOutcome = await brave(query, limit, key);
      if (braveOutcome.results.length || !braveOutcome.error) return braveOutcome;
      tried.push(braveOutcome.error ?? "brave_empty");
    } catch (err) {
      tried.push(`brave_threw:${(err instanceof Error ? err.message : String(err)).slice(0, 60)}`);
    }
  }

  // Relevance gate: a page about the word is not evidence about the product. A provider that
  // returns nothing relevant has not answered, so the next one is tried.
  for (const provider of [duckduckgo, duckduckgoLite, bingRss]) {
    let outcome: SearchOutcome;
    try {
      outcome = await provider(query, limit);
    } catch (err) {
      // A provider that throws is a provider that did not answer; the next one still gets its turn.
      tried.push(`${provider.name}_threw:${(err instanceof Error ? err.message : String(err)).slice(0, 60)}`);
      continue;
    }
    const relevant = outcome.results.filter((r) => isRelevant(r, terms));
    if (relevant.length >= MIN_RELEVANT) return { ...outcome, results: relevant, fallback: true, tried };
    tried.push(`${outcome.provider}_${relevant.length}_relevant_of_${outcome.results.length}`);
  }
  return { query, provider: "bing_rss", results: [], fallback: true, tried, error: `no_relevant_results: ${tried.join(" · ")}` };
}

/** The queries a brand brain needs answered, built from what the owner typed. */
export function brainQueries(input: { brand: string; category: string | null; country: string | null; product: string | null }): string[] {
  const brand = input.brand.trim();
  const category = (input.category ?? "").trim();
  const product = (input.product ?? brand).trim();
  const country = (input.country ?? "").trim();
  const place = country ? ` ${country}` : "";
  return [
    `${product} سعر${place}`,
    `${category || product} مصر أفضل${place}`,
    `${product} تجربة رأي${place}`,
    `${product} مشاكل شكاوى${place}`,
  ].map((q) => q.replace(/\s+/g, " ").trim());
}
