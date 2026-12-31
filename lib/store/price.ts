// The store page is the only source for a product's money facts. This reads what the page states —
// the price, the struck-through price and the rating — and nothing else. A page that cannot be read
// returns nulls, so the caller marks the product stale instead of keeping an old number.

import { roundMoney } from "../money/round";
export type StoreFacts = {
  name?: string;
  price?: number;
  wasPrice?: number;
  rating?: { value: number; count: number } | null;
};

/**
 * A money amount, from any of the ways a person or a page writes one.
 *
 * The bug this replaces: the offers regex captured `[\d.]+`, so `"price": "1,200"` matched `1` and a
 * 1200-pound product was written to the catalogue as 1 pound. A shop selling at a hundredth of its price
 * is not a display problem.
 *
 * One guard for every numeric field — price, sale price, cost, quantity, shipping, discount — because
 * five hand-rolled `Number(...)` calls drift, and the one that drifts is the one that costs money.
 * Accepts `1200`, `1,200`, `1.200`, `1 200`, `١٢٠٠`, `1,200.50`, `1.200,50`, with or without a currency
 * word. Returns null for anything that is not an amount, and never a guess.
 */
export function parseMoney(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? roundMoney(raw) : null;
  if (typeof raw !== "string") return null;
  // Arabic-Indic and Persian digits, and the Arabic thousands/decimal marks.
  const latin = raw
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\u066B]/g, ".")
    .replace(/[\u066C]/g, ",");
  // Currency words and spaces go; a minus sign is kept so the caller can refuse it by name.
  const stripped = latin.replace(/(?:ج\.م|جنيه|EGP|egp|\u00A0)/g, " ").replace(/\s+/g, "");
  const match = /^-?[\d.,]+$/.exec(stripped);
  if (!match) return null;
  let text = stripped;
  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    // Whichever comes last is the decimal mark; the other one groups thousands.
    if (lastComma > lastDot) text = text.replace(/\./g, "").replace(",", ".");
    else text = text.replace(/,/g, "");
  } else if (lastComma >= 0) {
    // `1,200` groups; `12,50` is a decimal comma. Three digits after the mark, and nothing else after
    // it, is the only shape a thousands group can take.
    text = /,\d{3}$/.test(text) && text.indexOf(",") === text.length - 4 ? text.replace(/,/g, "") : text.replace(",", ".");
  } else if (lastDot >= 0) {
    // `1.200` groups thousands; `1.2` and `649.00` are decimals.
    text = /\.\d{3}$/.test(text) && text.indexOf(".") === text.length - 4 ? text.replace(/\./g, "") : text;
  }
  const value = Number(text);
  return Number.isFinite(value) ? roundMoney(value) : null;
}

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
  const offer = html.match(/"price"\s*:\s*"?([\d.,]+)"?/);
  const high = html.match(/"priceSpecification"[^}]*"price"\s*:\s*"?([\d.,]+)"?/) || html.match(/"compareAtPrice"\s*:\s*"?([\d.,]+)"?/);
  const ratingValue = html.match(/"ratingValue"\s*:\s*"?([\d.]+)"?/);
  const reviewCount = html.match(/"reviewCount"\s*:\s*"?([\d]+)"?/);
  // The page as the customer reads it wins over the page's own structured data. On this store the two
  // disagree: the markup said 5 stars while the page said 4.7 (3), and the offers block said 699 while
  // the page said 649. A landing that repeats the higher of two numbers is overstating the shop.
  const heading = text.match(/#?\s*([A-Za-z][A-Za-z0-9 \-]{2,60})\s+(\d\.\d)\s*\((\d+)\)/);
  if (heading) {
    out.name = heading[1]!.trim();
    out.rating = { value: Number(heading[2]), count: Number(heading[3]) };
  } else {
    const visible = text.match(/(\d\.\d)\s*\(\s*(\d+)\s*\)/);
    out.rating = visible
      ? { value: Number(visible[1]), count: Number(visible[2]) }
      : ratingValue
        ? { value: Number(ratingValue[1]), count: reviewCount ? Number(reviewCount[1]) : 0 }
        : null;
  }

  // The price belongs to the product this page is about, and the page's own offers block says which
  // product that is. The first price in the text is not it: on 26 December the text led with 649,
  // the price of a hidden product shown elsewhere on the page, while the offers block said 699 —
  // and 699 is what the dashboard and the visitor's page both charge. So the structured offer wins,
  // and the text pair is only the fallback for a page that publishes no offers block.
  if (offer) out.price = parseMoney(offer[1]) ?? undefined;
  if (high) out.wasPrice = parseMoney(high[1]) ?? undefined;

  if (out.price === undefined) {
    const prices = [...text.matchAll(/([\d][\d,\.]{1,12})\s*(?:ج\.م|EGP|جنيه)/g)]
      .map((m) => parseMoney(m[1]))
      .filter((n): n is number => n !== null && n > 0);
    if (prices.length >= 2) {
      out.price = Math.min(prices[0]!, prices[1]!);
      if (out.wasPrice === undefined) out.wasPrice = Math.max(prices[0]!, prices[1]!);
    } else if (prices.length === 1) {
      out.price = prices[0];
    }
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
