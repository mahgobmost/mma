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

/** How many orders the board reads. Hitting the ceiling is said out loud, not hidden. */
const ORDERS_MAX = 1000;
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { Badge, Banner, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";
import { PAGE_LABELS } from "@/lib/nav";

const LIGHT: Record<Widget["state"], { tone: "success" | "warning" | "error" | "neutral"; label: string }> = {
  green: { tone: "success", label: "تمام" },
  yellow: { tone: "warning", label: "محتاج نظر" },
  red: { tone: "error", label: "خطر" },
  unknown: { tone: "neutral", label: "مفيش داتا" },
};

function show(widget: Widget): string {
  if (widget.value === null) return widget.note;
  if (widget.unit === "currency") return `${Math.round(widget.value).toLocaleString("ar-EG-u-nu-latn")} ج`;
  if (widget.unit === "percent") return `${toArabicDigits(String(widget.value))}%`;
  return toArabicDigits(String(widget.value));
}

function CeoPage() {
  const [projectId, setProjectId] = useState("");
  const [widgets, setWidgets] = useState<Widget[]>([]);
  const [orderCount, setOrderCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    setLoading(true);
    const sb = supabase();
    // One shop. The board used to add up every store the person can read and print the sum as one
    // store's numbers — a figure nobody could reproduce from any single shop's rows.
    const workspace = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    if (!workspace.id) {
      setError("مفيش مساحة عمل على الحساب ده.");
      setLoading(false);
      return;
    }
    const [orders, experiments, brain, runs, catalog, refunds] = await Promise.all([
      sb.from("landing_orders").select("status,total,created_at,ship_attempts,cod_collected,payment_status").eq("workspace_id", workspace.id).order("created_at", { ascending: false }).limit(ORDERS_MAX),
      sb.from("experiments").select("status").limit(200),
      id ? sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", id).limit(500) : Promise.resolve({ data: [], error: null }),
      id ? sb.from("runs").select("id").eq("project_id", id).order("created_at", { ascending: false }).limit(5) : Promise.resolve({ data: [], error: null }),
      // The catalogue count: brand health divides by this, not by the rows that happen to exist.
      sb.from("brand_brain_field_defs").select("id", { count: "exact", head: true }),
      // What was paid back in the same period: the board's money is the net, not the gross that only grows.
      sb.from("store_returns").select("amount").eq("workspace_id", workspace.id).eq("status", "refunded"),
    ]);
    const first =
      orders.error ??
      experiments.error ??
      (brain as { error: { message: string } | null }).error ??
      (runs as { error: { message: string } | null }).error ??
      (catalog as { error: { message: string } | null }).error;
    if (first) setError(humanError(first));
    setOrderCount(((orders.data ?? []) as unknown[]).length);
    const runIds = ((runs as { data: { id: string }[] | null }).data ?? []).map((r) => r.id);
    const stages = runIds.length
      ? await sb.from("run_stages").select("status").in("run_id", runIds).limit(500)
      : { data: [] as StageRow[], error: null };
    if (stages.error) setError(humanError(stages.error));
    const brainMap: Record<string, unknown> = {};
    for (const row of ((brain as { data: { section_key: string; field_key: string; value: unknown }[] | null }).data ?? [])) {
      brainMap[`${row.section_key}.${row.field_key}`] = row.value;
    }
    setWidgets(
      buildCeoWidgets({
        // The recorded collection under the name `collectedRevenue` reads, so the board's money is the
        // same money as the COD screen's.
        orders: ((orders.data ?? []) as (OrderRow & { cod_collected?: number | null })[]).map((row) => ({
          ...row,
          collected: row.cod_collected ?? null,
        })),
        variants: [],
        experiments: ((experiments.data ?? []) as { status: string }[]),
        stages: ((stages.data ?? []) as StageRow[]),
        brain: brainMap,
        brainCatalogTotal: (catalog as { count: number | null }).count,
        refunds: ((refunds as { data: Array<{ amount: number | null }> | null }).data ?? []),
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
    <AuthGuard>
      <Shell title={PAGE_LABELS["/ceo"] ?? "نظرة المدير"}>
        <PageHeader
          eyebrow="التشغيل"
          // The same source as the tab: this screen was named «نظرة المدير» in its header and
          // «مؤشرات الإدارة» in the rail, and a second literal is how that happens.
          title={PAGE_LABELS["/ceo"] ?? ""}
          description={
            orderCount >= ORDERS_MAX
              ? `أحد عشر مؤشرًا، وثلاث حالات، وطريق من كل مؤشر لسببه الجذري — محسوبة على أحدث ${ORDERS_MAX} أوردر، والفترة فيها أكتر.`
              : "أحد عشر مؤشرًا، وثلاث حالات، وطريق من كل مؤشر لسببه الجذري. المؤشر اللي الداتا مش بتجاوب عليه بيقول كده — مش صفر."
          }
          actions={
            <>
              {loading ? null : <Badge tone="success">{`${toArabicDigits(String(summary.green))} تمام`}</Badge>}
              {loading ? null : <Badge tone="warning">{`${toArabicDigits(String(summary.yellow))} محتاج نظر`}</Badge>}
              {loading ? null : <Badge tone="error">{`${toArabicDigits(String(summary.red))} خطر`}</Badge>}
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(summary.unknown))} مفيش داتا`}</Badge>}
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="34%" height={14} />
              <Skeleton height={110} />
              <Skeleton height={110} />
            </div>
          ) : widgets.length === 0 ? (
            <Card>
              <EmptyState
                art="generic"
                title="مفيش مؤشرات لسه"
                description="أول ما يبدأ التشغيل وتوصلك أوردرات، المؤشرات هتتقاس من الصفوف نفسها."
              />
            </Card>
          ) : (
            <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", minWidth: 0 }}>
              {widgets.map((widget) => (
                <Link key={widget.key} href={`${widget.href}/${suffix}`} style={{ textDecoration: "none", color: "inherit", display: "block", minWidth: 0 }}>
                  <Card>
                    <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
                      <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{widget.label}</strong>
                        <Badge tone={LIGHT[widget.state].tone}>{LIGHT[widget.state].label}</Badge>
                      </div>
                      <span
                        style={{
                          fontSize: widget.unit === "text" ? "var(--text-sm)" : "var(--text-xl)",
                          fontWeight: "var(--weight-title)" as unknown as number,
                          color: "var(--text-primary)",
                          fontVariantNumeric: "tabular-nums",
                          lineHeight: 1.5,
                        }}
                      >
                        {show(widget)}
                      </span>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{widget.note}</span>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)", lineHeight: 1.7 }}>{`السبب الجذري: ${widget.root_cause}`}</span>
                      {widget.estimated ? <Badge tone="warning">ده تقدير محسوب، مش قياس</Badge> : null}
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <CeoPage />
    </AuthGuard>
  );
}
