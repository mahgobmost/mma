// The brand brain as a graph: project → section → field → value.
//
// Nothing is invented here. A node exists because a row exists, and an edge exists because
// that row sits under that section and field. A project with no rows gives an empty graph,
// which is a true picture of an empty brain.

// `value` is jsonb in the database: a string arrives as a string, a list as an array, a
// number as a number. The graph shows it as text and never assumes one shape.
export type BrainRow = { section_key: string; field_key: string; item_key: string | null; value: unknown; tag?: string | null };

export function valueText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return "";
  }
}
export type GraphNode = { id: string; label: string; depth: number; kind: "project" | "section" | "field" | "value"; tag?: string | null; value?: string | null };
export type GraphEdge = { from: string; to: string };

export function buildBrainGraph(projectLabel: string, rows: BrainRow[]): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const rootId = "project";

  nodes.set(rootId, { id: rootId, label: projectLabel, depth: 0, kind: "project" });

  const link = (from: string, to: string) => {
    if (!edges.some((e) => e.from === from && e.to === to)) edges.push({ from, to });
  };

  for (const row of rows) {
    const sectionId = `s:${row.section_key}`;
    if (!nodes.has(sectionId)) {
      nodes.set(sectionId, { id: sectionId, label: row.section_key, depth: 1, kind: "section" });
      link(rootId, sectionId);
    }
    const fieldId = `f:${row.section_key}.${row.field_key}`;
    if (!nodes.has(fieldId)) {
      nodes.set(fieldId, { id: fieldId, label: row.field_key, depth: 2, kind: "field" });
      link(sectionId, fieldId);
    }
    const value = valueText(row.value);
    if (value) {
      const valueId = `v:${row.section_key}.${row.field_key}.${row.item_key ?? "default"}`;
      if (!nodes.has(valueId)) {
        nodes.set(valueId, { id: valueId, label: value.length > 60 ? `${value.slice(0, 57)}…` : value, depth: 3, kind: "value", tag: row.tag ?? null, value });
        link(fieldId, valueId);
      }
    }
  }

  return { nodes: Array.from(nodes.values()), edges };
}

export function graphStats(graph: { nodes: GraphNode[]; edges: GraphEdge[] }) {
  const byKind: Record<string, number> = {};
  for (const n of graph.nodes) byKind[n.kind] = (byKind[n.kind] ?? 0) + 1;
  return { nodes: graph.nodes.length, edges: graph.edges.length, byKind };
}
