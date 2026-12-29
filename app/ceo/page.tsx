"use client";
// The CEO view: eleven widgets, three lights, and a way back to the cause of every one.
//
// The spec's CEO DASHBOARD: revenue, profit, campaign health, brand health, research status, active
// experiments, top creative, top offer, top channel, weakest funnel step, cash forecast — green,
// yellow, red, and every widget links to its root cause. A widget the data cannot answer says so
// instead of showing a zero.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { buildCeoWidgets, lightSummary, type OrderRow, type StageRow, type Widget } from "@/lib/dashboard/ceo";

const LIGHT: Record<Widget["state"], { dot: string; label: string }> = {
  green: { dot: "#0a7", label: "تمام" },
  yellow: { dot: "#b45309", label: "محتاج نظر" },
  red: { dot: "#b91c1c", label: "خطر" },
  unknown: { dot: "#9ca3af", label: "مفيش داتا" },
};

function show(widget: Widget): string {
  if (widget.value === null) return widget.note;
  if (widget.unit === "currency") return `${Math.round(widget.value).toLocaleString("ar-EG")} ج`;
  if (widget.unit === "percent") return `${widget.value}%`;
  return String(widget.value);
}

function CeoPage() {
  const [projectId, setProjectId] = useState("");
  const [widgets, setWidgets] = useState<Widget[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    const sb = supabase();
    const [orders, experiments, brain, runs, catalog] = await Promise.all([
      sb.from("landing_orders").select("status,total,created_at,ship_attempts").order("created_at", { ascending: false }).limit(1000),
      sb.from("experiments").select("status").limit(200),
      id ? sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", id).limit(500) : Promise.resolve({ data: [], error: null }),
      id ? sb.from("runs").select("id").eq("project_id", id).order("created_at", { ascending: false }).limit(5) : Promise.resolve({ data: [], error: null }),
      // The catalogue count: brand health divides by this, not by the rows that happen to exist.
      sb.from("brand_brain_field_defs").select("id", { count: "exact", head: true }),
    ]);
    const first =
      orders.error ??
      experiments.error ??
      (brain as { error: { message: string } | null }).error ??
      (runs as { error: { message: string } | null }).error ??
      (catalog as { error: { message: string } | null }).error;
    if (first) setError(first.message);
    const runIds = ((runs as { data: { id: string }[] | null }).data ?? []).map((r) => r.id);
    const stages = runIds.length
      ? await sb.from("run_stages").select("status").in("run_id", runIds).limit(500)
      : { data: [] as StageRow[], error: null };
    if (stages.error) setError(stages.error.message);
    const brainMap: Record<string, unknown> = {};
    for (const row of ((brain as { data: { section_key: string; field_key: string; value: unknown }[] | null }).data ?? [])) {
      brainMap[`${row.section_key}.${row.field_key}`] = row.value;
    }
    setWidgets(
      buildCeoWidgets({
        orders: ((orders.data ?? []) as OrderRow[]),
        variants: [],
        experiments: ((experiments.data ?? []) as { status: string }[]),
        stages: ((stages.data ?? []) as StageRow[]),
        brain: brainMap,
        brainCatalogTotal: (catalog as { count: number | null }).count,
      }),
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const summary = useMemo(() => lightSummary(widgets), [widgets]);
  const suffix = projectId ? `?id=${projectId}` : "";

  return (
    <Shell title="نظرة المدير">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--destructive)", color: "var(--destructive)" }}>{error}</p>}
      {loading && <p className="text-sm text-muted">بيتحمّل…</p>}
      {!loading && (
        <>
          <p className="mb-4 text-sm">
            <span style={{ color: LIGHT.green.dot }}>● {summary.green} تمام</span>{"  "}
            <span style={{ color: LIGHT.yellow.dot }}>● {summary.yellow} محتاج نظر</span>{"  "}
            <span style={{ color: LIGHT.red.dot }}>● {summary.red} خطر</span>{"  "}
            <span style={{ color: LIGHT.unknown.dot }}>● {summary.unknown} مفيش داتا</span>
          </p>
          <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {widgets.map((widget) => (
              <Link
                key={widget.key}
                href={`${widget.href}/${suffix}`}
                className="block border p-3"
                style={{ borderColor: "var(--border)", borderRadius: 12 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <strong className="text-sm">{widget.label}</strong>
                  <span className="text-xs" style={{ color: LIGHT[widget.state].dot }}>
                    ● {LIGHT[widget.state].label}
                  </span>
                </div>
                <p style={{ fontSize: widget.unit === "text" ? 14 : 24, margin: "8px 0 4px", fontWeight: 700 }}>
                  {show(widget)}
                </p>
                <p className="text-xs text-muted">{widget.note}</p>
                <p className="text-xs" style={{ marginTop: 6 }}>
                  السبب الجذري: {widget.root_cause}
                </p>
                {widget.estimated && <p className="text-xs" style={{ marginTop: 4, color: LIGHT.yellow.dot }}>ده تقدير محسوب، مش قياس.</p>}
              </Link>
            ))}
          </section>
        </>
      )}
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <CeoPage />
    </AuthGuard>
  );
}
