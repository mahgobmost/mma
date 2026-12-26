"use client";
// The brain as a graph: what exists, under what, with which tag.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { buildBrainGraph, graphStats } from "@/lib/graph/brain";
import { buildEntityGraph, entityStats, kindLabel, linksToEdges } from "@/lib/graph/entities";

type Row = { section_key: string; field_key: string; item_key: string | null; value: unknown; tag: string | null; source?: string | null };
type Project = { id: string; product_name: string };

function Graph() {
  const [project, setProject] = useState<Project | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [statedLinks, setStatedLinks] = useState<unknown[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const id = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") : null;
    const p = await sb.from("projects").select("id,product_name").eq("id", id ?? "").maybeSingle();
    if (p.error) { setError(p.error.message); return; }
    if (!p.data) { setError("اللينك ناقص — لازم يكون فيه ?id=<المشروع>."); return; }
    setProject(p.data as Project);
    const f = await sb.from("brand_brain_fields").select("section_key,field_key,item_key,value,tag,source").eq("project_id", (p.data as Project).id);
    if (f.error) { setError(f.error.message); return; }
    setRows((f.data ?? []) as Row[]);
    const outputs = await sb.from("stage_outputs").select("body").eq("project_id", (p.data as Project).id).limit(200);
    if (!outputs.error) {
      const bodies = ((outputs.data ?? []) as { body: unknown }[])
        .map((row) => {
          if (typeof row.body === "string") {
            try {
              return JSON.parse(row.body) as unknown;
            } catch {
              return null;
            }
          }
          return row.body;
        })
        .filter(Boolean);
      setStatedLinks(bodies);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const graph = useMemo(() => buildBrainGraph(project?.product_name ?? "المشروع", rows), [project, rows]);
  const stats = useMemo(() => graphStats(graph), [graph]);
  const entities = useMemo(() => buildEntityGraph(rows as Parameters<typeof buildEntityGraph>[0]), [rows]);
  // Relations the stages themselves stated (optional links in a stage output). Only the ones whose
  // two ends exist in the graph are drawn; the rest are named as dropped.
  const stated = useMemo(() => {
    const all: { from: string; to: string; relation: string; why?: string | null }[] = [];
    for (const output of statedLinks) {
      const links = (output as { links?: unknown }).links;
      if (!Array.isArray(links)) continue;
      for (const link of links) {
        if (link && typeof link === "object" && typeof (link as { from?: unknown }).from === "string") {
          all.push(link as { from: string; to: string; relation: string; why?: string | null });
        }
      }
    }
    return linksToEdges(entities, all);
  }, [entities, statedLinks]);
  const entityTotals = useMemo(() => entityStats(entities), [entities]);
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

      <section className="mt-6">
        <h2 className="mb-1 text-sm font-semibold">كيانات التسويق والعلاقات بينها</h2>
        <p className="mb-3 text-xs text-muted">
          {entities.nodes.length} كيان · {entities.edges.length} علاقة · {entities.gaps.length} فراغ. العلاقة بترسم بس لو في الصف اللي بيقولها، والفراغ بيتقال مش بيتخمّن.
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="border border-line p-2">
            <h3 className="mb-2 text-xs font-semibold text-muted">الكيانات</h3>
            <ul className="space-y-1 text-xs">
              {Object.entries(entityTotals.byKind).map(([kind, count]) => (
                <li key={kind} className="flex justify-between border-b border-line pb-1">
                  <span>{kindLabel(kind as Parameters<typeof kindLabel>[0])}</span>
                  <span className="text-muted">{count}</span>
                </li>
              ))}
              {entities.nodes.length === 0 && <li className="text-muted">مفيش كيانات لسه.</li>}
            </ul>
          </div>
          <div className="border border-line p-2">
            <h3 className="mb-2 text-xs font-semibold text-muted">العلاقات</h3>
            <ul className="space-y-1 text-xs">
              {entities.edges.map((e) => (
                <li key={`${e.from}-${e.relation}-${e.to}`} className="border-b border-line pb-1">
                  <span className="block break-words">
                    {entities.nodes.find((n) => n.id === e.from)?.label ?? e.from} ← {e.relation} ← {entities.nodes.find((n) => n.id === e.to)?.label ?? e.to}
                  </span>
                  <span className="text-muted">{e.why}</span>
                </li>
              ))}
              {entities.edges.length === 0 && <li className="text-muted">مفيش علاقات اتقالت في البيانات.</li>}
              {stated.edges.map((e) => (
                <li key={`stated-${e.from}-${e.relation}-${e.to}`} className="border-b border-line pb-1">
                  <span className="block break-words">
                    {entities.nodes.find((n) => n.id === e.from)?.label ?? e.from} ← {e.relation} ← {entities.nodes.find((n) => n.id === e.to)?.label ?? e.to}
                  </span>
                  <span className="text-muted">من مخرج مرحلة: {e.why}</span>
                </li>
              ))}
              {stated.dropped.length > 0 && (
                <li className="text-muted">{stated.dropped.length} وصلة قالتها المراحل واترفضت لأن طرفها مش في الجراف.</li>
              )}
            </ul>
          </div>
          <div className="border border-line p-2">
            <h3 className="mb-2 text-xs font-semibold text-muted">الفراغات</h3>
            <ul className="space-y-1 text-xs">
              {entities.gaps.map((g) => (
                <li key={g} className="border-b border-line pb-1">{g}</li>
              ))}
            </ul>
            {entities.without_source.length > 0 && (
              <p className="mt-2 text-xs text-muted">من غير مصدر ({entities.without_source.length}): {entities.without_source.slice(0, 8).join(" · ")}</p>
            )}
          </div>
        </div>
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Graph /></AuthGuard>;
}
