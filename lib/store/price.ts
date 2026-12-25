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

  const heading = text.match(/#?\s*([A-Za-z][A-Za-z0-9 \-]{2,60})\s+(\d\.\d)\s*\((\d+)\)/);
  if (heading) {
    out.name = heading[1]!.trim();
    out.rating = { value: Number(heading[2]), count: Number(heading[3]) };
  } else {
    const rating = text.match(/(\d\.\d)\s*\(\s*(\d+)\s*\)/);
    out.rating = rating ? { value: Number(rating[1]), count: Number(rating[2]) } : null;
  }

  // Prices appear as "1,300 ج.م 649 ج.م" — the struck-through price first, the live price second.
  const prices = [...text.matchAll(/([\d][\d,\.]{1,12})\s*(?:ج\.م|EGP|جنيه)/g)]
    .map((m) => Number(m[1]!.replace(/,/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (prices.length >= 2) {
    out.wasPrice = Math.max(prices[0]!, prices[1]!);
    out.price = Math.min(prices[0]!, prices[1]!);
  } else if (prices.length === 1) {
    out.price = prices[0];
  }

  return out;
}
