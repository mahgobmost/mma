"use client";
// The brain as a graph: what exists, under what, with which tag.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { buildBrainGraph, graphStats } from "@/lib/graph/brain";

type Row = { section_key: string; field_key: string; item_key: string | null; value: string | null; tag: string | null };
type Project = { id: string; product_name: string };

function Graph() {
  const [project, setProject] = useState<Project | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const id = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") : null;
    const p = await sb.from("projects").select("id,product_name").eq("id", id ?? "").maybeSingle();
    if (p.error) { setError(p.error.message); return; }
    if (!p.data) { setError("اللينك ناقص — لازم يكون فيه ?id=<المشروع>."); return; }
    setProject(p.data as Project);
    const f = await sb.from("brand_brain_fields").select("section_key,field_key,item_key,value,tag").eq("project_id", (p.data as Project).id);
    if (f.error) { setError(f.error.message); return; }
    setRows((f.data ?? []) as Row[]);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const graph = useMemo(() => buildBrainGraph(project?.product_name ?? "المشروع", rows), [project, rows]);
  const stats = useMemo(() => graphStats(graph), [graph]);
  const byDepth = [0, 1, 2, 3].map((d) => graph.nodes.filter((n) => n.depth === d));

  return (
    <Shell title="خريطة البرين">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      <p className="mb-4 text-xs text-muted">{stats.nodes} عقدة · {stats.edges} وصلة · {stats.byKind.value ?? 0} قيمة مكتوبة · {stats.byKind.field ?? 0} حقل</p>
      <section className="grid gap-3 md:grid-cols-4">
        {byDepth.map((column, depth) => (
          <div key={depth} className="border border-line p-2">
            <h2 className="mb-2 text-xs font-semibold text-muted">{["المشروع", "الأقسام", "الحقول", "القيم"][depth]} ({column.length})</h2>
            <ul className="space-y-1 text-xs">
              {column.map((n) => (
                <li key={n.id} className="border-b border-line pb-1">
                  <span className="block break-words">{n.label}</span>
                  {n.tag && <span className="text-muted">{n.tag}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Graph /></AuthGuard>;
}
