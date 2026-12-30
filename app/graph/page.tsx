"use client";
// The brain as a graph: what exists, under what, with which tag.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/kit";
import { ProjectPicker } from "@/components/project-picker";
import { supabase } from "@/lib/supabase";
import { buildBrainGraph, graphStats } from "@/lib/graph/brain";
import { buildEntityGraph, entityStats, kindLabel, linksToEdges } from "@/lib/graph/entities";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";

type Row = { section_key: string; field_key: string; item_key: string | null; value: unknown; tag: string | null; source?: string | null };
type Project = { id: string; product_name: string };

const DEPTH_LABEL = ["المشروع", "الأقسام", "الحقول", "القيم"];

function Graph() {
  const [project, setProject] = useState<Project | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [statedLinks, setStatedLinks] = useState<unknown[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [noProject, setNoProject] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const id = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") : null;
    // No project id is not a database error: it is the rail opening the screen. Nothing is queried
    // with an empty id, so the page never shows a cast error to the person reading it.
    if (!id) { setNoProject(true); setLoading(false); return; }
    setNoProject(false);
    const p = await sb.from("projects").select("id,product_name").eq("id", id).maybeSingle();
    if (p.error) { setError("الخريطة مفتحتش — جرّب تحدّث الصفحة."); setLoading(false); return; }
    if (!p.data) { setError("المشروع ده مش موجود أو مش من حقك تشوفه."); setLoading(false); return; }
    setProject(p.data as Project);
    const f = await sb.from("brand_brain_fields").select("section_key,field_key,item_key,value,tag,source").eq("project_id", (p.data as Project).id);
    if (f.error) { setError(humanError(f.error)); setLoading(false); return; }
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
    setLoading(false);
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

  const label = (nodeId: string) => entities.nodes.find((n) => n.id === nodeId)?.label ?? nodeId;

  return (
    <AuthGuard>
      <Shell title="خريطة البرين">
        <PageHeader
          eyebrow="البراند"
          title="خريطة البرين"
          description="البرين زي ما هو: أقسام وحقول وقيم تحت بعض، وكيانات التسويق والعلاقات اللي البيانات نفسها قالتها. الفراغ بيتقال — مش بيتخمّن."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(stats.nodes))} عقدة`}</Badge>}
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(stats.edges))} وصلة`}</Badge>}
              {loading ? null : <Badge tone="info">{`${toArabicDigits(String(stats.byKind.value ?? 0))} قيمة مكتوبة`}</Badge>}
              {loading ? null : <Badge tone="info">{`${toArabicDigits(String(stats.byKind.field ?? 0))} حقل`}</Badge>}
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="الخريطة مفتحتش">{error}</Banner> : null}

          {noProject ? (
            <Card>
              <ProjectPicker basePath="/graph" title="خريطة البرين" description="الخريطة بتتقرا لمشروع واحد. اختار المشروع وهتتفتح حقوله وكياناته." />
            </Card>
          ) : loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="32%" height={14} />
              <Skeleton height={120} />
              <Skeleton height={120} />
            </div>
          ) : (
            <>
              <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", minWidth: 0 }}>
                {byDepth.map((column, depth) => (
                  <Card key={depth} title={DEPTH_LABEL[depth]} description={`${toArabicDigits(String(column.length))} عقدة`}>
                    {column.length === 0 ? (
                      <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش حاجة هنا لسه.</span>
                    ) : (
                      <ul style={{ display: "grid", gap: 6, margin: 0, padding: 0, listStyle: "none", minWidth: 0 }}>
                        {column.map((n) => (
                          <li key={n.id} style={{ display: "grid", gap: 2, borderTop: "1px solid var(--border-hair)", paddingTop: 6, minWidth: 0 }}>
                            <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", overflowWrap: "anywhere" }}>{n.label}</span>
                            {n.tag ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{n.tag}</span> : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                ))}
              </div>

              <Card
                title="كيانات التسويق والعلاقات بينها"
                description={`${toArabicDigits(String(entities.nodes.length))} كيان · ${toArabicDigits(String(entities.edges.length))} علاقة · ${toArabicDigits(String(entities.gaps.length))} فراغ. العلاقة بترسم بس لو في الصف اللي بيقولها، والفراغ بيتقال مش بيتخمّن.`}
              >
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", minWidth: 0 }}>
                  <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                    <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>الكيانات</strong>
                    {entities.nodes.length === 0 ? (
                      <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش كيانات لسه.</span>
                    ) : (
                      <ul style={{ display: "grid", gap: 4, margin: 0, padding: 0, listStyle: "none" }}>
                        {Object.entries(entityTotals.byKind).map(([kind, count]) => (
                          <li key={kind} style={{ display: "flex", justifyContent: "space-between", gap: 8, borderTop: "1px solid var(--border-hair)", paddingTop: 4, fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
                            <span>{kindLabel(kind as Parameters<typeof kindLabel>[0])}</span>
                            <span style={{ fontVariantNumeric: "tabular-nums" }}>{toArabicDigits(String(count))}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                    <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>العلاقات</strong>
                    {entities.edges.length === 0 && stated.edges.length === 0 && stated.dropped.length === 0 ? (
                      <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش علاقات اتقالت في البيانات.</span>
                    ) : (
                      <ul style={{ display: "grid", gap: 6, margin: 0, padding: 0, listStyle: "none", minWidth: 0 }}>
                        {entities.edges.map((e) => (
                          <li key={`${e.from}-${e.relation}-${e.to}`} style={{ borderTop: "1px solid var(--border-hair)", paddingTop: 4, minWidth: 0 }}>
                            <span style={{ display: "block", fontSize: "var(--text-13)", color: "var(--text-primary)", overflowWrap: "anywhere" }}>{`${label(e.from)} ← ${e.relation} ← ${label(e.to)}`}</span>
                            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{e.why}</span>
                          </li>
                        ))}
                        {stated.edges.map((e) => (
                          <li key={`stated-${e.from}-${e.relation}-${e.to}`} style={{ borderTop: "1px solid var(--border-hair)", paddingTop: 4, minWidth: 0 }}>
                            <span style={{ display: "block", fontSize: "var(--text-13)", color: "var(--text-primary)", overflowWrap: "anywhere" }}>{`${label(e.from)} ← ${e.relation} ← ${label(e.to)}`}</span>
                            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{`من مخرج مرحلة: ${e.why ?? ""}`}</span>
                          </li>
                        ))}
                        {stated.dropped.length > 0 ? (
                          <li style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{`${toArabicDigits(String(stated.dropped.length))} وصلة قالتها المراحل واترفضت لأن طرفها مش في الجراف.`}</li>
                        ) : null}
                      </ul>
                    )}
                  </div>

                  <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                    <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>الفراغات</strong>
                    {entities.gaps.length === 0 ? (
                      <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش فراغ مسجّل.</span>
                    ) : (
                      <ul style={{ display: "grid", gap: 4, margin: 0, padding: 0, listStyle: "none" }}>
                        {entities.gaps.map((g) => (
                          <li key={g} style={{ borderTop: "1px solid var(--border-hair)", paddingTop: 4, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.7 }}>{g}</li>
                        ))}
                      </ul>
                    )}
                    {entities.without_source.length > 0 ? (
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{`من غير مصدر (${toArabicDigits(String(entities.without_source.length))}): ${entities.without_source.slice(0, 8).join(" · ")}`}</span>
                    ) : null}
                  </div>
                </div>
              </Card>

              {!project ? (
                <Card>
                  <EmptyState art="generic" title="مفيش مشروع مفتوح" description="افتح الخريطة من شاشة المشاريع عشان تتقرا حقول المشروع." />
                </Card>
              ) : null}
            </>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <AuthGuard><Graph /></AuthGuard>;
}
