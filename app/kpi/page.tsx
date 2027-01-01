"use client";
// KPI: the numbers the owner asked to see, each with its target and its measurement.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { buildKpis, meetsTarget, type Kpi } from "@/lib/kpi/score";
import { isOutputSection } from "@/lib/brand/coverage";
import { completeness, type FieldRow } from "@/lib/brand-brain/rules";
import { Badge, Banner, Card, PageHeader } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { activeProjectId } from "@/lib/projects/active";

type Run = { id: string; status: string; created_at: string };
type Stage = { run_id: string; status: string };
type Call = { outcome: string; prompt_tokens: number | null; completion_tokens: number | null; duration_ms: number | null };

const UNIT: Record<Kpi["unit"], string> = { percent: "%", count: "", seconds: "ث", tokens: "توكِن" };

const NO_DATA = "مفيش داتا";

function KpiPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [calls, setCalls] = useState<Call[]>([]);
  const [brain, setBrain] = useState<{ filled: number; total: number }>({ filled: 0, total: 0 });
  const [coverage, setCoverage] = useState<{ inputs: { percent: number | null; filled: number; total: number }; outputs: { percent: number | null; filled: number; total: number } } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const fromLink = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";
    // الأرقام دي بتاعة المتجر المختار. القراية كانت بلا فلتر مساحة، فكانت بتجمع تشغيل كل المتاجر اللي
    // المستخدم عضو فيها — أو مالقاش حاجة وقال «—» على مساحة فيها شغل. نفس دالة المساحة اللي كل الشاشات بتقرا بيها.
    const mine = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    if (mine.error) setError(mine.error);
    const workspaceId = mine.id;
    // المشروع من اللينك، ولو مفيش لينك من نفس دالة المشروع اللي كل الشاشات بتقرا بيها. الشاشة كانت
    // بتقرا `?id=` بس، فمن القايمة (من غير id) كانت بتقول «٠ من ٩٦» على برين فيه حقل مليان،
    // و`/project` كان بيقول «١ من ٩٦» — رقمين لحاجة واحدة.
    const id = fromLink || (workspaceId ? (await activeProjectId(sb as never, workspaceId)).id ?? "" : "");
    if (!workspaceId) {
      setRuns([]);
      setStages([]);
      setCalls([]);
      setLoading(false);
      return;
    }
    const [r, s, c, defs] = await Promise.all([
      sb.from("runs").select("id,status,created_at").eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(50),
      sb.from("run_stages").select("run_id,status").eq("workspace_id", workspaceId).limit(2000),
      sb.from("stage_calls").select("outcome,prompt_tokens,completion_tokens,duration_ms").eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(2000),
      sb.from("brand_brain_field_defs").select("id", { count: "exact", head: true }),
    ]);
    const first = r.error ?? s.error ?? c.error ?? defs.error;
    if (first) setError(humanError(first));
    setRuns((r.data ?? []) as Run[]);
    setStages((s.data ?? []) as Stage[]);
    setCalls((c.data ?? []) as Call[]);
    let filled = 0;
    if (id) {
      const f = await sb.from("brand_brain_fields").select("id", { count: "exact", head: true }).eq("project_id", id);
      if (f.error) setError(humanError(f.error));
      filled = f.count ?? 0;
    }
    if (id) {
      // The denominator is split: a page can fill an input, and only a stage can fill an output.
      // The same definition /project uses: every field the catalogue defines, and a field counts as
      // filled when its row is not tagged MISSING and its value is not empty. Two different
      // completeness numbers for one word is what this replaces.
      const [secRows, defRows, fieldRows] = await Promise.all([
        sb.from("brand_brain_sections").select("key,label").order("order_no"),
        sb.from("brand_brain_field_defs").select("section_key,field_key,label").limit(2000),
        sb.from("brand_brain_fields").select("section_key,field_key,item_key,value,tag").eq("project_id", id).limit(2000),
      ]);
      // A failed read is not "the brain is 0% full". The coverage block disappears and the reason is
      // on the screen, because a zero here reads as "you have filled nothing" and that is a different
      // statement from "we could not read it".
      const coverageRead = secRows.error ?? defRows.error ?? fieldRows.error;
      if (coverageRead) {
        setCoverage(null);
        setError(humanError(coverageRead));
      } else {
        const defs = (defRows.data ?? []) as Array<{ section_key: string; field_key: string; label: string }>;
        const sections = ((secRows.data ?? []) as Array<{ key: string; label: string }>).map((section) => ({
          key: section.key,
          label: section.label,
          fields: defs.filter((def) => def.section_key === section.key).map((def) => ({ key: def.field_key, label: def.label, question: "" })),
        }));
        const full = completeness((fieldRows.data ?? []) as FieldRow[], sections);
        const part = (list: typeof full.sections) => {
          const total = list.reduce((sum, section) => sum + section.total, 0);
          const done = list.reduce((sum, section) => sum + section.done, 0);
          return { filled: done, total, percent: total ? Math.round((done / total) * 1000) / 10 : null };
        };
        setCoverage({
          inputs: part(full.sections.filter((section) => !isOutputSection(section.key))),
          outputs: part(full.sections.filter((section) => isOutputSection(section.key))),
        });
      }
    }
    setBrain({ filled, total: defs.count ?? 0 });
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const latest = runs[0];
  const latestStages = latest ? stages.filter((s) => s.run_id === latest.id) : [];
  // A call with no token count adds nothing to the sum, and averaging it as zero seconds drags the
  // average down. Both numbers say how many calls they actually rest on.
  const tokensCounted = calls.filter((c) => typeof c.prompt_tokens === "number" || typeof c.completion_tokens === "number").length;
  const tokens = calls.reduce((sum, c) => sum + (c.prompt_tokens ?? 0) + (c.completion_tokens ?? 0), 0);
  const msCounted = calls.filter((c) => typeof c.duration_ms === "number").length;
  const avgMs = msCounted > 0 ? Math.round(calls.reduce((sum, c) => sum + (c.duration_ms ?? 0), 0) / msCounted) : 0;

  const kpis = useMemo(
    () =>
      buildKpis({
        stagesDone: latestStages.filter((s) => s.status === "done").length,
        stagesTotal: latestStages.length,
        stagesFlagged: latestStages.filter((s) => s.status === "flagged").length,
        brainFilled: brain.filled,
        brainTotal: brain.total,
        calls: calls.length,
        callsOk: calls.filter((c) => c.outcome === "ok").length,
        tokens,
        avgMs,
        runs: runs.length,
        runsDone: runs.filter((r) => r.status === "done").length,
      }),
    [latestStages, brain, calls, tokens, avgMs, runs],
  );

  const measured = kpis.filter((kpi) => kpi.value !== null).length;

  return (
    <AuthGuard>
      <Shell title="مؤشرات الأداء">
        <PageHeader
          eyebrow="التشغيل"
          title="مؤشرات الأداء"
          description="الأرقام اللي بتهم: كل مؤشر بقيمته وهدفه ومنين اتقاس. اللي مش مقاس بيقول «مفيش داتا» — مش صفر."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(measured))} من ${toArabicDigits(String(kpis.length))} مقاس`}</Badge>}
              {loading ? null : <Badge tone={runs.length ? "info" : "neutral"}>{`${toArabicDigits(String(runs.length))} رن`}</Badge>}
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

          <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
            {kpis.map((kpi) => {
              const verdict = meetsTarget(kpi);
              const tone = verdict === "meets" ? "success" : verdict === "misses" ? "error" : "neutral";
              const verdictLabel = verdict === "meets" ? "في الهدف" : verdict === "misses" ? "تحت الهدف" : "مش مقاس";
              return (
                <Card key={kpi.key}>
                  <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{kpi.label}</span>
                    <strong style={{ fontSize: "var(--text-xl)", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>
                      {kpi.value === null ? NO_DATA : `${kpi.value.toLocaleString("ar-EG-u-nu-latn")}${UNIT[kpi.unit]}`}
                    </strong>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>
                      {kpi.target === null ? "بلا هدف" : `الهدف ${toArabicDigits(String(kpi.target))}${UNIT[kpi.unit]}`} · {kpi.note}
                    </span>
                    <span><Badge tone={tone}>{verdictLabel}</Badge></span>
                  </div>
                </Card>
              );
            })}
          </div>

          {coverage ? (
            <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
              <Card title="مدخلات البرين" description="بتتعبأ من صفحات البراند برين أو منك.">
                <strong style={{ fontSize: "var(--text-xl)", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>
                  {coverage.inputs.percent === null ? NO_DATA : `${toArabicDigits(String(coverage.inputs.percent))}%`}
                </strong>
                <p style={{ margin: "6px 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                  {`${toArabicDigits(String(coverage.inputs.filled))} من ${toArabicDigits(String(coverage.inputs.total))} حقل`}
                </p>
              </Card>
              <Card title="مخرجات المراحل" description="مش بتتعبأ غير لما السلسلة تشتغل.">
                <strong style={{ fontSize: "var(--text-xl)", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>
                  {coverage.outputs.percent === null ? NO_DATA : `${toArabicDigits(String(coverage.outputs.percent))}%`}
                </strong>
                <p style={{ margin: "6px 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                  {`${toArabicDigits(String(coverage.outputs.filled))} من ${toArabicDigits(String(coverage.outputs.total))} حقل`}
                </p>
              </Card>
            </div>
          ) : null}

          {tokensCounted < calls.length || msCounted < calls.length ? (
            <Banner sticky tone="info" title="أرقام مش مقاسة بالكامل">
              {tokensCounted < calls.length
                ? `${toArabicDigits(String(calls.length - tokensCounted))} نداء من ${toArabicDigits(String(calls.length))} مالوش توكنات مقاسة — مجموع التوكنات أقل من الحقيقي.`
                : ""}
              {tokensCounted < calls.length && msCounted < calls.length ? " " : ""}
              {msCounted < calls.length ? `متوسط الزمن محسوب على ${toArabicDigits(String(msCounted))} نداء من ${toArabicDigits(String(calls.length))}.` : ""}
            </Banner>
          ) : null}

          {!loading && runs.length === 0 ? (
            <Banner sticky tone="neutral" title="لسه مفيش تشغيل">
              أول ما تشغّل مشروع، المؤشرات هتتقاس من التشغيلة نفسها. لحد ساعتها كل مؤشر بيقول «مفيش داتا».
            </Banner>
          ) : null}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <AuthGuard><KpiPage /></AuthGuard>;
}
