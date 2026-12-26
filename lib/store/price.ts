// The store page is the only source for a product's money facts. This reads what the page states —
// the price, the struck-through price and the rating — and nothing else. A page that cannot be read
// returns nulls, so the caller marks the product stale instead of keeping an old number.
export type StoreFacts = {
  name?: string;
  price?: number;
  wasPrice?: number;
  rating?: { value: number; count: number } | null;
};

function textOf(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ");
}

export function parseStorePage(html: string): StoreFacts {
  const text = textOf(html);
  const out: StoreFacts = {};

  // What the page ends up showing: the store's own script rewrites the displayed number after load,
  // and the structured data it publishes carries that same number. So the offers block is the
  // rendered truth; the raw text is only a fallback.
  const offer = html.match(/"price"\s*:\s*"?([\d.]+)"?/);
  const high = html.match(/"priceSpecification"[^}]*"price"\s*:\s*"?([\d.]+)"?/) || html.match(/"compareAtPrice"\s*:\s*"?([\d.]+)"?/);
  const ratingValue = html.match(/"ratingValue"\s*:\s*"?([\d.]+)"?/);
  const reviewCount = html.match(/"reviewCount"\s*:\s*"?([\d]+)"?/);
  if (offer) out.price = Number(offer[1]);
  if (high) out.wasPrice = Number(high[1]);
  if (ratingValue) out.rating = { value: Number(ratingValue[1]), count: reviewCount ? Number(reviewCount[1]) : 0 };

  const heading = text.match(/#?\s*([A-Za-z][A-Za-z0-9 \-]{2,60})\s+(\d\.\d)\s*\((\d+)\)/);
  if (heading && !out.rating) {
    out.name = heading[1]!.trim();
    out.rating = { value: Number(heading[2]), count: Number(heading[3]) };
  } else if (!out.rating) {
    const rating = text.match(/(\d\.\d)\s*\(\s*(\d+)\s*\)/);
    out.rating = rating ? { value: Number(rating[1]), count: Number(rating[2]) } : null;
  }

  // Prices appear as "1,300 ج.م 649 ج.م" — the struck-through price first, the live price second.
  const prices = [...text.matchAll(/([\d][\d,\.]{1,12})\s*(?:ج\.م|EGP|جنيه)/g)]
    .map((m) => Number(m[1]!.replace(/,/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (prices.length >= 2) {
    if (out.wasPrice === undefined) out.wasPrice = Math.max(prices[0]!, prices[1]!);
    if (out.price === undefined) out.price = Math.min(prices[0]!, prices[1]!);
  } else if (prices.length === 1 && out.price === undefined) {
    out.price = prices[0];
  }

  return out;
}

/**
 * The store page is read over the network, so it fails for reasons that have nothing to do with the
 * price: a slow response, a blip, a store that answers the next request fine. One failed attempt is
 * not evidence of a stale price, so the read is tried twice before the caller marks the page stale.
 */
export async function readStorePage(url: string, fetchImpl: typeof fetch = fetch, attempts = 2): Promise<string | null> {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const res = await fetchImpl(url, { headers: { "cache-control": "no-cache" } });
      if (res.ok) return await res.text();
    } catch {
      /* the next attempt decides */
    }
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return null;
}

/**
 * How one check moves a product's price state. A single failed read is a network blip; three in a row
 * is a store we cannot read, and the merchant has to see that instead of a silent old number. A
 * successful read always clears the doubt and moves "last checked" forward.
 */
export function nextPriceAttempt(
  facts: { priceCheckedAt?: string; priceFailures?: number },
  ok: boolean,
  nowIso: string,
  limit = 3,
): { priceFailures: number; priceStale: boolean; priceCheckedAt?: string; priceFailedAt?: string } {
  if (ok) return { priceFailures: 0, priceStale: false, priceCheckedAt: nowIso, priceFailedAt: undefined };
  const priceFailures = (facts.priceFailures ?? 0) + 1;
  return { priceFailures, priceStale: priceFailures >= limit, priceCheckedAt: facts.priceCheckedAt, priceFailedAt: nowIso };
}
