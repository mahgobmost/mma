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
  // **الفاصلة العشرية فاصلة عشرية.** القاعدة القديمة كانت بتقرا أي فاصلة واحدة وراها ٣ أرقام كأنها
  // فاصل آلاف: `1.500` بقت 1500، و`100.123` بقت 100123 — منتج بـ1.5 جنيه بيتسجل ألف وخمسمية. اللي
  // بيكتب سعر بيكتب رقم واحد؛ التجميع بيبان لما يكون فيه أكتر من فاصل واحد (1,200,000).
  const parts = text.split(/[.,]/);
  if (parts.length === 2) {
    const head = parts[0] ?? "";
    const tail = parts[1] ?? "";
    const sep = /[.,]/.exec(text)?.[0] ?? ".";
    // الفاصلة اللي وراها **تلات أرقام بالظبط** وقبلها ١–٣ أرقام هي فاصل آلاف (`1,200`).
    // أي حاجة تانية علامة عشرية — وده اللي بيمنع `1.500` إنها تبقى ١٥٠٠.
    if (sep === "," && tail.length === 3 && head.length >= 1 && head.length <= 3) text = `${head}${tail}`;
    else text = `${head}.${tail}`;
  } else if (parts.length > 2) {
    const last = parts[parts.length - 1] ?? "";
    const groups = parts.slice(1);
    if (last.length === 3 && groups.every((group) => group.length === 3)) {
      // 1,200,000 — كل المجموعات تلاتات: فاصل آلاف.
      text = parts.join("");
    } else {
      // آخر فاصل عشري، والباقي تجميع: 1,234.56
      text = `${parts.slice(0, -1).join("")}.${last}`;
    }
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
  // صفر-مقصود: عدّاد أخطاء سعر (عدد)، مش مبلغ — والزيادة بواحد على عدّاد فاضي تبدأ من صفر.
  const priceFailures = (facts.priceFailures ?? 0) + 1;
  return { priceFailures, priceStale: priceFailures >= limit, priceCheckedAt: facts.priceCheckedAt, priceFailedAt: nowIso };
}

/**
 * سعر جاي من صفحة أو استيراد — **مش** من إيد المستخدم.
 *
 * الفرق في النية: اللي بيكتب `1.5` في خانة السعر يعني جنيه ونص، مفيش حد بيكتب 1500 كده. اللي جاي من
 * صفحة أجنبية ممكن يكون `1.200` = ألف وميتين. الرقم الغامض (`1.200` لوحده) **مش بيتخمّن**: بيرجع
 * null والمستخدم بيتأكد. التخمين الغلط هنا بيبيع منتج بربع جنيه.
 */
export function parseScrapedMoney(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? roundMoney(raw) : null;
  if (typeof raw !== "string") return null;
  const latin = raw
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\u066B]/g, ".")
    .replace(/[\u066C]/g, ",");
  const stripped = latin.replace(/(?:ج\.م|جنيه|EGP|egp|\u00A0)/g, " ").replace(/\s+/g, "");
  if (!/^-?[\d.,]+$/.test(stripped)) return null;
  // فاصلة واحدة وراها ٣ أرقام بالظبط = غامضة (1.200: ألف وميتين ولا 1.2؟). بنسأل، مش بنخمّن.
  const single = /^-?\d{1,3}([.,])\d{3}$/.exec(stripped);
  if (single && single[1] === ".") return null;
  return parseMoney(raw);
}
