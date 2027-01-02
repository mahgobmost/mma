// A struck price is the merchant's claim, not the page's.
//
// The control shipped on, and the source route invented the number when she stated none: `price × 1.25`
// became a struck price, and the badge computed «20% خصم» from it. On a cash-on-delivery page that is a
// discount nobody gave, printed as the first number a customer reads.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_OPTIONS, renderLanding } from "@/lib/landing/render-options";
import { schemaDefaults } from "@/lib/landing/schema";
import { RENDER_VERSION, isStaleRender } from "@/lib/landing/render-version";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

const facts = { name: "سيروم", brand: "XT", price: 349, wasPrice: 449, currency: "ج.م", images: [], bundles: [], trust: [], specs: [], inBox: [], governorates: ["القاهرة"], freeShipping: true, cod: true } as never;
const copy = { headline: "سيروم", subhead: "سطر", benefits: ["أ"], faqs: [], ctas: ["اطلب"], closing: "اطلب" } as never;
const bank = { headline: ["سيروم"], subhead: ["سطر"], offer: ["عرض"], cta: ["اطلب"], trust: ["شحن"], closing: ["اطلب"] } as never;

describe("the struck price and its badge", () => {
  it("ship off", () => {
    expect(DEFAULT_OPTIONS.showWasPrice).toBeFalsy();
    expect(schemaDefaults().showWasPrice).toBe(false);
  });

  it("do not print on a page that did not ask for them", () => {
    const { html } = renderLanding(facts, copy, bank, {});
    expect(html).not.toContain('class="was"');
    expect(html).not.toContain("خصم");
  });

  it("print when the merchant turned them on and stated a higher price", () => {
    const { html } = renderLanding(facts, copy, bank, { showWasPrice: true });
    expect(html).toContain('class="was"');
    expect(html).toContain("خصم");
  });

  it("never print a badge without a real difference", () => {
    const same = { ...(facts as object), wasPrice: 349 } as never;
    const { html } = renderLanding(same, copy, bank, { showWasPrice: true });
    expect(html).not.toContain("خصم");
  });

  it("the source route no longer invents one", () => {
    const source = read("app/api/landing/source/route.ts");
    expect(source).not.toContain("price * 1.25");
    // الشكل القديم كان `?? 0` — رقم مخترع بيتحوّل لسعر مشطوب. اللي بيتأكد منه دلوقتي إن الغياب بيفضل غياب.
    expect(source).toContain("parseScrapedMoney(body.wasPrice ?? null)");
    expect(source).not.toMatch(/wasPrice \?\? 0\) \?\? 0/);
  });

  it("a template change reaches pages already out", () => {
    // The stamp is what draws «أعد نشر». A page built before this fix has to read as stale, and a page
    // built by this build must not — that is the contract. Pinning the literal number here tested
    // nothing about republishing and broke on every honest bump.
    expect(isStaleRender({ render_version: "2026-12-31.2" })).toBe(true);
    expect(isStaleRender({ render_version: RENDER_VERSION })).toBe(false);
  });
});
