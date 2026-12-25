import { describe, expect, it } from "vitest";
import { buildBrainGraph, graphStats } from "./brain";

const rows = [
  { section_key: "identity", field_key: "name", item_key: "default", value: "ساعة T Ultra", tag: "FACT" },
  { section_key: "identity", field_key: "category", item_key: "default", value: "ساعات", tag: "FACT" },
  { section_key: "offer", field_key: "price", item_key: "default", value: "699", tag: "FACT" },
  { section_key: "offer", field_key: "compare_at", item_key: "default", value: "", tag: null },
];

describe("buildBrainGraph", () => {
  it("has a project node even with no rows", () => {
    const g = buildBrainGraph("ساعة T Ultra", []);
    expect(g.nodes).toHaveLength(1);
    expect(g.edges).toHaveLength(0);
  });

  it("builds one section per section_key and one field per field", () => {
    const g = buildBrainGraph("ساعة T Ultra", rows);
    const stats = graphStats(g);
    expect(stats.byKind.project).toBe(1);
    expect(stats.byKind.section).toBe(2);
    expect(stats.byKind.field).toBe(4);
  });

  it("does not make a value node for an empty value", () => {
    const g = buildBrainGraph("ساعة T Ultra", rows);
    expect(g.nodes.filter((n) => n.kind === "value")).toHaveLength(3);
  });

  it("reads a jsonb value of any shape without crashing", () => {
    const g = buildBrainGraph("ساعة T Ultra", [
      { section_key: "offer", field_key: "price", item_key: "default", value: 699, tag: "FACT" },
      { section_key: "offer", field_key: "compare_at", item_key: "default", value: { amount: 1300, currency: "EGP" }, tag: "FACT" },
    ]);
    const values = g.nodes.filter((n) => n.kind === "value");
    expect(values).toHaveLength(2);
    expect(values[0]?.label).toBe("699");
    expect(values[1]?.label).toContain("1300");
  });

  it("keeps a node per row instead of duplicating edges", () => {
    const g = buildBrainGraph("ساعة T Ultra", [...rows, ...rows]);
    const stats = graphStats(g);
    expect(stats.byKind.section).toBe(2);
    expect(stats.byKind.value).toBe(3);
  });
});
