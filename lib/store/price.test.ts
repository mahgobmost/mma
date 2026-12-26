import { describe, expect, it } from "vitest";
import { nextPriceAttempt, readStorePage } from "./price";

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
