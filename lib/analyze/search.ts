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

export type SearchOutcome = {
  query: string;
  provider: "brave" | "duckduckgo";
  results: SearchResult[];
  /** Set when the provider answered with an error or a block. The caller names it, not hides it. */
  error?: string;
};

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

async function brave(query: string, limit: number, key: string): Promise<SearchOutcome> {
  const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${limit}`;
  const res = await fetch(url, { headers: { accept: "application/json", "x-subscription-token": key } });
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

async function duckduckgo(query: string, limit: number): Promise<SearchOutcome> {
  const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
    headers: { "user-agent": UA, accept: "text/html" },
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

/** One query, best available provider. `key` is a parameter so tests never read the environment. */
export async function searchWeb(query: string, opts: { limit?: number; key?: string | null } = {}): Promise<SearchOutcome> {
  const limit = Math.max(1, Math.min(10, opts.limit ?? 5));
  const key = (opts.key ?? process.env.BRAVE_API_KEY ?? "").trim();
  if (key) {
    const braveOutcome = await brave(query, limit, key);
    if (braveOutcome.results.length || !braveOutcome.error) return braveOutcome;
    // A refused key is worth knowing about, but it must not take the feature down.
    const fallback = await duckduckgo(query, limit);
    return { ...fallback, error: braveOutcome.error };
  }
  return duckduckgo(query, limit);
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
