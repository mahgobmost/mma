// The market stage's outside evidence: every line has a URL, every hole has a reason.
import { describe, expect, it } from "vitest";
import type { SearchOutcome } from "../analyze/search";
import type { CompetitorProfile } from "../competitors/profile";
import { buildUserPrompt, type StageInput } from "./execute";
import {
  EVIDENCE_LINE_CAP,
  EVIDENCE_STAGE,
  competitorUrlsFromBrain,
  evidenceBlock,
  evidenceEnabled,
  marketInputsFromBrain,
  marketQueries,
  mergePacks,
  packFromCompetitorPages,
  packFromSearch,
  packIsEmpty,
} from "./evidence";
import { collectMarketEvidence, collectStageEvidence, type EvidenceDeps } from "./evidence-collect";

const brain = [
  { field: "company.brand_name", value: "T Ultra", tag: "FACT" },
  { field: "company.category", value: "ساعات", tag: "FACT" },
  { field: "company.country", value: "مصر", tag: "FACT" },
  { field: "products.products", value: [{ name: "ساعة T Ultra", price: 699 }], tag: "FACT" },
  { field: "competitors.competitors", value: [{ name: "منافس", url: "https://rival.example/store" }, { name: "بلا لينك" }], tag: "FACT" },
];

const outcome = (over: Partial<SearchOutcome> = {}): SearchOutcome => ({
  query: "ساعة T Ultra سعر مصر",
  provider: "duckduckgo",
  results: [{ title: "ساعة T Ultra بـ٦٩٩", url: "https://shop.example/t-ultra", snippet: "الساعة بـ٦٩٩ جنيه وضمان سنة" }],
  ...over,
});

const profile: CompetitorProfile = {
  website: "rival.example",
  fields: [
    { key: "pricing", value: "الأسعار المعلنة: 599 EGP", certainty: "FACT", quote: "599 جنيه" },
    { key: "runs_ads", value: "بيحمّل أدوات تتبّع", certainty: "INFERENCE", quote: null },
    { key: "margin", value: "", certainty: "UNSURE", quote: null },
  ],
  unsure: ["ميزانيته الإعلانية"],
};

describe("the gate is off until someone says on", () => {
  it("reads anything but the word on as off", () => {
    expect(evidenceEnabled({})).toBe(false);
    expect(evidenceEnabled({ STAGE_EVIDENCE: "1" })).toBe(false);
    expect(evidenceEnabled({ STAGE_EVIDENCE: "true" })).toBe(false);
    expect(evidenceEnabled({ STAGE_EVIDENCE: "on" })).toBe(true);
  });

  it("builds for the market stage, which is the one whose order asks for the outside world", () => {
    expect(EVIDENCE_STAGE).toBe("agent_8");
  });
});

describe("the inputs come from the brand brain, not from the model", () => {
  it("reads the four values the queries need, each from its own field", () => {
    expect(marketInputsFromBrain(brain)).toEqual({ brand: "T Ultra", product: "ساعة T Ultra", category: "ساعات", country: "مصر" });
  });

  it("leaves a missing value empty instead of inventing one", () => {
    expect(marketInputsFromBrain([{ field: "company.brand_name", value: "T Ultra" }])).toEqual({
      brand: "T Ultra",
      product: "T Ultra",
      category: "",
      country: "",
    });
  });

  it("takes competitor links the brain already names, and nothing else", () => {
    expect(competitorUrlsFromBrain(brain)).toEqual(["https://rival.example/store"]);
  });

  it("asks no query at all when the brain names no product", () => {
    expect(marketQueries({ brand: "", product: "", category: "", country: "" })).toEqual([]);
  });

  it("builds every query from typed values, with no number and no claim of its own", () => {
    const queries = marketQueries({ brand: "T Ultra", product: "ساعة T Ultra", category: "ساعات", country: "مصر" });
    expect(queries.length).toBe(5);
    expect(queries).toContain("ساعة T Ultra سعر مصر");
    expect(queries.some((q) => /\d/.test(q))).toBe(false);
  });
});

describe("a search answer is a line with its page, or a gap with its reason", () => {
  it("keeps the page's own words and the URL they came from", () => {
    const pack = packFromSearch([outcome()]);
    expect(pack.lines).toHaveLength(1);
    expect(pack.lines[0]!.source).toBe("https://shop.example/t-ultra");
    expect(pack.lines[0]!.quote).toContain("٦٩٩");
    expect(pack.lines[0]!.certainty).toBe("FACT");
    expect(pack.gaps).toEqual([]);
  });

  it("marks a title without a snippet as an inference, because nobody read the page", () => {
    const pack = packFromSearch([outcome({ results: [{ title: "ساعة T Ultra", url: "https://shop.example/t", snippet: "" }] })]);
    expect(pack.lines[0]!.certainty).toBe("INFERENCE");
    expect(pack.lines[0]!.quote).toBeNull();
  });

  it("names an empty answer as a gap, with the provider's own reason and every provider tried", () => {
    const pack = packFromSearch([
      outcome({ results: [], provider: "bing_rss", error: "no_relevant_results", tried: ["tavily_0_relevant_of_0", "duckduckgo_threw:timeout"] }),
    ]);
    expect(pack.lines).toEqual([]);
    expect(pack.gaps).toHaveLength(1);
    expect(pack.gaps[0]!.what).toContain("ساعة T Ultra");
    expect(pack.gaps[0]!.reason).toContain("no_relevant_results");
    expect(pack.gaps[0]!.reason).toContain("duckduckgo_threw:timeout");
  });
});

describe("a competitor page gives what it states and names what it hides", () => {
  it("turns stated fields into sourced lines and leaves the unsure ones as gaps", () => {
    const pack = packFromCompetitorPages([{ url: "https://rival.example/store", profile }], [{ url: "https://dead.example", reason: "الصفحة رجّعت 404" }]);
    expect(pack.lines.map((l) => l.text)).toEqual([
      "rival.example · pricing: الأسعار المعلنة: 599 EGP",
      "rival.example · runs_ads: بيحمّل أدوات تتبّع",
    ]);
    expect(pack.lines.every((l) => l.source === "https://rival.example/store")).toBe(true);
    const whats = pack.gaps.map((g) => g.what);
    expect(whats).toContain("rival.example: margin");
    expect(whats).toContain("rival.example: ميزانيته الإعلانية");
    expect(whats).toContain("صفحة https://dead.example");
    expect(pack.gaps.find((g) => g.what === "صفحة https://dead.example")!.reason).toBe("الصفحة رجّعت 404");
  });
});

describe("the pack the stage reads", () => {
  it("says nothing when there is nothing to say", () => {
    expect(evidenceBlock(null)).toEqual([]);
    expect(evidenceBlock({ lines: [], gaps: [] })).toEqual([]);
    expect(packIsEmpty({ lines: [], gaps: [] })).toBe(true);
  });

  it("carries the source on every line and the rule that a hole is not an estimate", () => {
    const block = evidenceBlock(packFromSearch([outcome()])).join("\n");
    expect(block).toContain("https://shop.example/t-ultra");
    expect(block).toContain("ممنوع تكتب رقم أو ادعاء سوقي مش في السطور اللي فوق");
    expect(block).toContain("missing_information");
  });

  it("cuts at the cap and says how much it cut, instead of dropping it quietly", () => {
    const many: SearchOutcome[] = [
      outcome({
        results: Array.from({ length: EVIDENCE_LINE_CAP + 5 }, (_, i) => ({
          title: `نتيجة ${i}`,
          url: `https://shop.example/${i}`,
          snippet: `وصف ${i}`,
        })),
      }),
    ];
    const pack = packFromSearch(many);
    const block = evidenceBlock(pack).join("\n");
    expect(block).toContain("باقي نتائج البحث (5 سطر)");
    expect(block).toContain(`اتقصّ عند ${EVIDENCE_LINE_CAP}`);
  });

  it("merges two packs without repeating a line", () => {
    const once = packFromSearch([outcome()]);
    const merged = mergePacks(once, once);
    expect(merged.lines).toHaveLength(1);
  });
});

describe("the stage prompt", () => {
  const base: StageInput = {
    runId: "run-1",
    stageNo: 1,
    agentKey: "agent_8",
    promptText: "**الدور:** Senior Market Research Director.",
    brandBrain: [{ field: "company.brand_name", value: "T Ultra", tag: "FACT", confidence: "high", source: "العميل" }],
    qualityThreshold: 85,
  };

  it("is exactly what it was before when no pack is passed", () => {
    expect(buildUserPrompt(base)).not.toContain("دليل من الخارج");
    expect(buildUserPrompt({ ...base, evidence: null })).toBe(buildUserPrompt(base));
  });

  it("carries the evidence and its sources when a pack is passed", () => {
    const prompt = buildUserPrompt({ ...base, evidence: packFromSearch([outcome()]) });
    expect(prompt).toContain("دليل من الخارج");
    expect(prompt).toContain("https://shop.example/t-ultra");
    expect(prompt).toContain("٦٩٩");
  });
});

describe("the collector never invents and never cancels the other queries", () => {
  const deps = (over: Partial<EvidenceDeps> = {}): EvidenceDeps => ({
    search: async (query) => (query.includes("شكاوى") ? { query, provider: "bing_rss", results: [], error: "no_relevant_results" } : outcome({ query })),
    fetchPage: async () => "<html><title>rival</title></html>",
    ...over,
  });

  it("keeps the answers and names the query that failed", async () => {
    const pack = await collectMarketEvidence({ brand: "T Ultra", product: "ساعة T Ultra", category: "ساعات", country: "مصر" }, deps());
    expect(pack.lines.length).toBeGreaterThan(0);
    expect(pack.gaps.some((g) => g.what.includes("شكاوى"))).toBe(true);
  });

  it("turns a thrown search into a gap with the throw's own words", async () => {
    const pack = await collectMarketEvidence(
      { brand: "T Ultra", product: "ساعة T Ultra", category: "ساعات", country: "مصر" },
      deps({ search: async (query) => { throw new Error("socket hang up"); } }),
    );
    expect(pack.lines).toEqual([]);
    expect(pack.gaps.every((g) => g.reason.includes("search_threw: socket hang up"))).toBe(true);
  });

  it("says the brain has no competitor link instead of searching for one", async () => {
    const pack = await collectStageEvidence({ brand: "T Ultra", product: "ساعة T Ultra", category: "ساعات", country: "مصر" }, [], deps());
    expect(pack.gaps.some((g) => g.what === "صفحات المنافسين")).toBe(true);
    expect(pack.gaps.find((g) => g.what === "صفحات المنافسين")!.reason).toContain("مفيهوش لينك منافس");
  });
});
