// What a search may fill, and what it must never pretend to know.
import { describe, expect, it } from "vitest";
import { brainQueries } from "../analyze/search";
import { competitorsFrom, fillPlanFromSearch } from "./search-fill";
import type { SearchOutcome } from "../analyze/search";

const outcome = (query: string, results: Array<[string, string, string]>): SearchOutcome => ({
  query,
  provider: "duckduckgo",
  results: results.map(([title, url, snippet]) => ({ title, url, snippet })),
});

const outcomes = [
  outcome("ساعة T Ultra سعر مصر", [
    ["ساعة T Ultra — XTStores", "https://xtstores.online/t-ultra", "ساعة ذكية بـ٦٩٩ جنيه، الدفع عند الاستلام"],
    ["ساعة ذكية مشابهة — متجر تاني", "https://other-watches.com/p/1", "ساعة ذكية بسعر ٧٥٠ جنيه"],
  ]),
  outcome("ساعات ذكية مصر أفضل", [
    ["مشاكل الساعات الذكية الرخيصة", "https://reviews.example/cheap-watches", "أشهر شكوى إن البطارية بتخلص بسرعة والشاشة بتتخرب"],
  ]),
];

describe("queries are built from what the owner typed", () => {
  it("asks about price, alternatives, reviews and complaints in his market", () => {
    const queries = brainQueries({ brand: "XTStores", category: "ساعات ذكية", country: "مصر", product: "ساعة T Ultra" });
    expect(queries.length).toBe(4);
    expect(queries[0]).toContain("ساعة T Ultra");
    expect(queries.some((q) => q.includes("مشاكل"))).toBe(true);
  });
});

describe("competitors come from their own pages, never from the brand itself", () => {
  it("skips the brand's own domain and keeps the other store", () => {
    const rows = competitorsFrom(outcomes, "XTStores");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.url).toContain("other-watches.com");
  });

  it("does not treat a social post as a competitor", () => {
    const rows = competitorsFrom([outcome("q", [["بوست", "https://facebook.com/p/1", "عرض"]])], "XTStores");
    expect(rows).toHaveLength(0);
  });
});

describe("the search fills what it can support and names the rest", () => {
  const plan = fillPlanFromSearch(outcomes, { brand: "XTStores", product: "ساعة T Ultra" });
  const byField = new Map(plan.map((p) => [p.field, p]));

  it("fills competitors with their page and the snippet that says it", () => {
    const row = byField.get("competitors.competitors");
    expect(row?.tag).toBe("FACT");
    expect(row?.quote).toContain("٧٥٠");
    expect(row?.sourceUrl).toContain("other-watches.com");
  });

  it("fills search intent as an inference and shows what it rested on", () => {
    const row = byField.get("market.search_intent");
    expect(row?.tag).toBe("INFERENCE");
    expect(row?.quote).toBeTruthy();
  });

  it("fills pains only from a result that actually complains", () => {
    const row = byField.get("audience.pains");
    expect(row?.tag).toBe("FACT");
    expect(row?.quote).toContain("البطارية");
  });

  it("refuses to infer market size or a persona from search results", () => {
    for (const field of ["market.demand", "audience.persona", "market.trends"]) {
      expect(byField.get(field)?.tag).toBe("MISSING");
      expect(byField.get(field)?.value).toBe("");
    }
  });

  it("says so plainly when nothing came back", () => {
    const empty = fillPlanFromSearch([outcome("q", [])], { brand: "XTStores", product: "ساعة T Ultra" });
    expect(empty.every((p) => p.tag === "MISSING")).toBe(true);
  });
});
