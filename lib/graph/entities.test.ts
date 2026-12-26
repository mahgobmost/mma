import { describe, expect, it } from "vitest";
import { RELATIONS, REQUIRED_KINDS, UNSUPPORTED_RELATIONS, buildEntityGraph, entityStats, itemsOf, kindLabel, linksToEdges } from "./entities";

const brandRow = { section_key: "company", field_key: "brand_name", value: "XT Stores", tag: "FACT", source: "xtstores.online" };
const audienceRow = { section_key: "audience", field_key: "segments", value: ["موظفات ٢٥-٣٥", "طلبة"], tag: "INFERENCE", source: null };
const competitorRow = { section_key: "competitors", field_key: "competitors", value: [{ name: "منافس أ" }, { name: "منافس ب" }], tag: "FACT", source: "منافس أ" };
const productRow = { section_key: "products", field_key: "products", value: [{ name: "ساعة T3000", price: 1200 }], tag: "FACT", source: null };
const offerRow = { section_key: "offers", field_key: "offers", value: [{ name: "عرض الإطلاق", product: "ساعة T3000" }, { name: "عرض بدون منتج" }], tag: "ASSUMPTION", source: null };

describe("items", () => {
  it("names a list item by its own name, never by its JSON", () => {
    expect(itemsOf([{ name: "أ" }, { title: "ب" }, { label: "ج" }]).map((i) => i.label)).toEqual(["أ", "ب", "ج"]);
    expect(itemsOf([{}])).toEqual([]);
    expect(itemsOf([])).toEqual([]);
  });

  it("splits a written list into lines and drops the empty ones", () => {
    expect(itemsOf("أول\nثاني\n\nثالث").map((i) => i.label)).toEqual(["أول", "ثاني", "ثالث"]);
  });

  it("ignores an empty or missing value", () => {
    expect(itemsOf(null)).toEqual([]);
    expect(itemsOf("   ")).toEqual([]);
    expect(itemsOf(undefined)).toEqual([]);
  });
});

describe("the entity graph", () => {
  it("draws nothing when the brain is empty, and says what is missing", () => {
    const graph = buildEntityGraph([]);
    expect(graph.nodes).toEqual([]);
    expect(graph.edges).toEqual([]);
    for (const kind of REQUIRED_KINDS) expect(graph.gaps).toContain(`مفيش ${kindLabel(kind)} في البراند برين`);
  });

  it("makes one node per entity, and never two with the same id", () => {
    const graph = buildEntityGraph([brandRow, audienceRow, competitorRow, productRow, offerRow]);
    const ids = graph.nodes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(graph.nodes.filter((n) => n.kind === "audience")).toHaveLength(2);
    expect(graph.nodes.filter((n) => n.kind === "competitor")).toHaveLength(2);
  });

  it("targets the audiences the brand named", () => {
    const graph = buildEntityGraph([brandRow, audienceRow]);
    const targets = graph.edges.filter((e) => e.relation === "targets");
    expect(targets).toHaveLength(2);
    expect(targets.every((e) => e.from === "brand:xt-stores")).toBe(true);
  });

  it("draws a competitor as competing with the brand, not the other way round", () => {
    const graph = buildEntityGraph([brandRow, competitorRow]);
    const edges = graph.edges.filter((e) => e.relation === "competes_with");
    expect(edges).toHaveLength(2);
    expect(edges.every((e) => e.to === "brand:xt-stores")).toBe(true);
  });

  it("links an offer to a product only when the offer names one", () => {
    const graph = buildEntityGraph([productRow, offerRow]);
    const edges = graph.edges.filter((e) => e.relation === "depends_on");
    expect(edges).toHaveLength(1);
    expect(edges[0]!.from).toBe("offer:عرض-الإطلاق");
    expect(edges[0]!.to).toBe("product:ساعة-t3000");
  });

  it("draws validated_by only for a FACT that names a source", () => {
    const graph = buildEntityGraph([brandRow, audienceRow]);
    const edges = graph.edges.filter((e) => e.relation === "validated_by");
    expect(edges).toHaveLength(1);
    expect(graph.nodes.some((n) => n.kind === "source" && n.label === "xtstores.online")).toBe(true);
    expect(graph.without_source).toContain("موظفات ٢٥-٣٥");
  });

  it("uses only the relations the spec names", () => {
    const allowed = ["targets", "competes_with", "supports", "contradicts", "depends_on", "improves", "generated_by", "validated_by"];
    const graph = buildEntityGraph([brandRow, audienceRow, competitorRow, productRow, offerRow]);
    for (const edge of graph.edges) expect(allowed).toContain(edge.relation);
  });

  it("says which relations the brain data cannot support instead of drawing them", () => {
    const graph = buildEntityGraph([brandRow, audienceRow]);
    for (const relation of UNSUPPORTED_RELATIONS) {
      expect(graph.gaps.some((g) => g.includes(relation))).toBe(true);
      expect(graph.edges.some((e) => e.relation === relation)).toBe(false);
    }
  });

  it("counts what it drew", () => {
    const graph = buildEntityGraph([brandRow, audienceRow, competitorRow]);
    const stats = entityStats(graph);
    expect(stats.nodes).toBe(graph.nodes.length);
    expect(stats.byKind.brand).toBe(1);
    expect(stats.byRelation.competes_with).toBe(2);
  });
});

describe("links a stage states", () => {
  const graph = buildEntityGraph([brandRow, audienceRow, competitorRow, productRow, offerRow]);

  it("draws a link whose two ends exist", () => {
    const { edges, dropped } = linksToEdges(graph, [{ from: "offer:عرض-الإطلاق", to: "desire:x", relation: "supports" }]);
    expect(dropped).toHaveLength(1);
    expect(edges).toHaveLength(0);
    const known = linksToEdges(graph, [{ from: "offer:عرض-الإطلاق", to: "product:ساعة-t3000", relation: "supports", why: "العرض بيقوي المنتج" }]);
    expect(known.dropped).toEqual([]);
    expect(known.edges[0]).toEqual({ from: "offer:عرض-الإطلاق", to: "product:ساعة-t3000", relation: "supports", why: "العرض بيقوي المنتج" });
  });

  it("refuses a relation outside the spec's list", () => {
    const { edges, dropped } = linksToEdges(graph, [{ from: "offer:عرض-الإطلاق", to: "product:ساعة-t3000", relation: "likes" }]);
    expect(edges).toEqual([]);
    expect(dropped[0]!.reason).toContain("مش في القائمة");
  });

  it("names the eight relations once", () => {
    expect(RELATIONS).toHaveLength(8);
  });
});
