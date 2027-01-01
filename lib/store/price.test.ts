import { describe, expect, it } from "vitest";
import { nextPriceAttempt, readStorePage, parseMoney, parseStorePage } from "./price";

// A store page that fails once is not a stale price. The sync run on 26/12 read one page as stale
// while twenty-four pages pointing at the same URL came back fine, so the read is tried twice.
describe("reading the store page", () => {
  it("returns the page when the first attempt works", async () => {
    let calls = 0;
    const stub = (async () => {
      calls += 1;
      return { ok: true, text: async () => "<html>سعر</html>" } as Response;
    }) as unknown as typeof fetch;
    await expect(readStorePage("https://example.invalid/p", stub)).resolves.toBe("<html>سعر</html>");
    expect(calls).toBe(1);
  });

  it("tries again after a blip instead of calling the price stale", async () => {
    let calls = 0;
    const stub = (async () => {
      calls += 1;
      if (calls === 1) throw new Error("network");
      return { ok: true, text: async () => "<html>٦٩٩</html>" } as Response;
    }) as unknown as typeof fetch;
    await expect(readStorePage("https://example.invalid/p", stub)).resolves.toBe("<html>٦٩٩</html>");
    expect(calls).toBe(2);
  });

  it("gives up after the second attempt and says so with null", async () => {
    let calls = 0;
    const stub = (async () => {
      calls += 1;
      return { ok: false, status: 503, text: async () => "" } as Response;
    }) as unknown as typeof fetch;
    await expect(readStorePage("https://example.invalid/p", stub)).resolves.toBeNull();
    expect(calls).toBe(2);
  });
});

// One failed read is a blip; three in a row is a store we cannot read, and the merchant has to see it.
describe("the price state after a check", () => {
  const now = "2026-12-26T12:00:00.000Z";
  const earlier = "2026-12-26T09:00:00.000Z";

  it("clears the doubt and moves last-checked forward on a good read", () => {
    const next = nextPriceAttempt({ priceCheckedAt: earlier, priceFailures: 2 }, true, now);
    expect(next).toEqual({ priceFailures: 0, priceStale: false, priceCheckedAt: now, priceFailedAt: undefined });
  });

  it("keeps the last successful read when a read fails", () => {
    const next = nextPriceAttempt({ priceCheckedAt: earlier, priceFailures: 0 }, false, now);
    expect(next.priceFailures).toBe(1);
    expect(next.priceStale).toBe(false);
    expect(next.priceCheckedAt).toBe(earlier);
    expect(next.priceFailedAt).toBe(now);
  });

  it("says stale on the third failed read in a row, not before", () => {
    expect(nextPriceAttempt({ priceCheckedAt: earlier, priceFailures: 1 }, false, now).priceStale).toBe(false);
    expect(nextPriceAttempt({ priceCheckedAt: earlier, priceFailures: 2 }, false, now).priceStale).toBe(true);
  });
});

// A shop selling at a hundredth of its price is not a display bug. The offers regex captured `[\d.]+`,
// so `"price": "1,200"` matched `1` and a 1200-pound product was stored as 1 pound.
describe("parseMoney reads an amount the way a person writes it", () => {
  it("reads the same 1200 from every spelling a merchant or a page might use", () => {
    // `1.200` خرجت من القايمة دي: على الحي `1.500` في خانة السعر اتسجلت 1500 — نقطة واحدة وراها ٣
    // أرقام هي علامة عشرية عند اللي بيكتب، والتجميع بيفضل للفاصلة (`1,200`) أو لأكتر من مجموعة.
    for (const written of ["1200", "1,200", "1 200", "١٢٠٠", "1,٢٠٠", "1200.00", "1,200.00", "EGP 1,200"]) {
      expect(parseMoney(written), written).toBe(1200);
    }
  });

  it("keeps a real decimal a decimal", () => {
    expect(parseMoney("1.5")).toBe(1.5);
    expect(parseMoney("649.00")).toBe(649);
    expect(parseMoney("1,200.50")).toBe(1200.5);
    expect(parseMoney("1.200,50")).toBe(1200.5);
    expect(parseMoney("12,50")).toBe(12.5);
  });

  it("answers null for anything that is not an amount, instead of a guess", () => {
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("على حسب")).toBeNull();
    expect(parseMoney("مجاني")).toBeNull();
    expect(parseMoney(null)).toBeNull();
    expect(parseMoney(undefined)).toBeNull();
    expect(parseMoney({})).toBeNull();
    expect(parseMoney(NaN)).toBeNull();
  });

  it("reads a page's structured price without stopping at the comma", () => {
    const facts = parseStorePage('<html><script>{"price": "1,200", "compareAtPrice": "1,500"}</script></html>');
    expect(facts.price).toBe(1200);
    expect(facts.wasPrice).toBe(1500);
  });
});
