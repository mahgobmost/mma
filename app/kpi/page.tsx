"use client";
// KPI: the numbers the owner asked to see, each with its target and its measurement.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { buildKpis, meetsTarget, type Kpi } from "@/lib/kpi/score";
import { splitCoverage } from "@/lib/brand/coverage";

type Run = { id: string; status: string; created_at: string };
type Stage = { run_id: string; status: string };
type Call = { outcome: string; prompt_tokens: number | null; completion_tokens: number | null; duration_ms: number | null };

const UNIT: Record<Kpi["unit"], string> = { percent: "%", count: "", seconds: "ث", tokens: "توكِن" };

function KpiPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [calls, setCalls] = useState<Call[]>([]);
  const [brain, setBrain] = useState<{ filled: number; total: number }>({ filled: 0, total: 0 });
  const [coverage, setCoverage] = useState<{ inputs: { percent: number | null; filled: number; total: number }; outputs: { percent: number | null; filled: number; total: number } } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const id = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") : null;
    const [r, s, c, defs] = await Promise.all([
      sb.from("runs").select("id,status,created_at").order("created_at", { ascending: false }).limit(50),
      sb.from("run_stages").select("run_id,status").limit(2000),
      sb.from("stage_calls").select("outcome,prompt_tokens,completion_tokens,duration_ms").order("created_at", { ascending: false }).limit(2000),
      sb.from("brand_brain_field_defs").select("id", { count: "exact", head: true }),
    ]);
    const first = r.error ?? s.error ?? c.error ?? defs.error;
    if (first) setError(first.message);
    setRuns((r.data ?? []) as Run[]);
    setStages((s.data ?? []) as Stage[]);
    setCalls((c.data ?? []) as Call[]);
    let filled = 0;
    if (id) {
      const f = await sb.from("brand_brain_fields").select("id", { count: "exact", head: true }).eq("project_id", id);
      if (f.error) setError(f.error.message);
      filled = f.count ?? 0;
    }
    if (id) {
      // The denominator is split: a page can fill an input, and only a stage can fill an output.
      const [defRows, fieldRows] = await Promise.all([
        sb.from("brand_brain_field_defs").select("section_key,field_key").limit(1000),
        sb.from("brand_brain_fields").select("section_key,field_key").eq("project_id", id).limit(2000),
      ]);
      // A failed read is not "the brain is 0% full". The coverage block disappears and the reason is
      // on the screen, because a zero here reads as "you have filled nothing" and that is a different
      // statement from "we could not read it".
      const coverageRead = defRows.error ?? fieldRows.error;
      if (coverageRead) {
        setCoverage(null);
        setError(coverageRead.message);
      } else {
        const have = new Set(((fieldRows.data ?? []) as Array<{ section_key: string; field_key: string }>).map((r) => `${r.section_key}.${r.field_key}`));
        const states = ((defRows.data ?? []) as Array<{ section_key: string; field_key: string }>).map((d) => ({ section: d.section_key, filled: have.has(`${d.section_key}.${d.field_key}`) }));
        const split = splitCoverage(states);
        setCoverage({ inputs: split.inputs, outputs: split.outputs });
      }
    }
    setBrain({ filled, total: defs.count ?? 0 });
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

  return (
    <Shell title="مؤشرات الأداء">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => {
          const verdict = meetsTarget(k);
          return (
            <div key={k.key} className="border border-line p-3">
              <p className="text-xs text-muted">{k.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {k.value === null ? "مفيش داتا" : `${k.value.toLocaleString("ar-EG")}${UNIT[k.unit]}`}
              </p>
              <p className="mt-1 text-xs text-muted">
                {k.target === null ? "بلا هدف" : `الهدف ${k.target}${UNIT[k.unit]}`} · {k.note}
              </p>
              <p className="mt-1 text-xs" style={{ color: verdict === "misses" ? "var(--destructive)" : undefined }}>
                {verdict === "meets" ? "في الهدف" : verdict === "misses" ? "تحت الهدف" : "مش مقاس"}
              </p>
            </div>
          );
        })}
      </section>
      {coverage && (
        <section className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="border border-line p-3">
            <p className="text-xs text-muted">مدخلات البرين (بتتعبأ من صفحاته أو منك)</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{coverage.inputs.percent === null ? "مفيش داتا" : `${coverage.inputs.percent}%`}</p>
            <p className="mt-1 text-xs text-muted">{coverage.inputs.filled} من {coverage.inputs.total} حقل</p>
          </div>
          <div className="border border-zinc-300 p-3">
            <p className="text-xs text-muted">مخرجات المراحل (مش بتتعبأ غير لما السلسلة تشتغل)</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{coverage.outputs.percent === null ? "مفيش داتا" : `${coverage.outputs.percent}%`}</p>
            <p className="mt-1 text-xs text-muted">{coverage.outputs.filled} من {coverage.outputs.total} حقل</p>
          </div>
        </section>
      )}
      {(tokensCounted < calls.length || msCounted < calls.length) && (
        <p className="mt-3 text-xs text-muted">
          {tokensCounted < calls.length && `${calls.length - tokensCounted} نداء من ${calls.length} مالوش توكنات مقاسة — مجموع التوكنات أقل من الحقيقي.`}
          {tokensCounted < calls.length && msCounted < calls.length ? " " : ""}
          {msCounted < calls.length && `متوسط الزمن محسوب على ${msCounted} نداء من ${calls.length}.`}
        </p>
      )}
      <p className="mt-4 text-xs text-muted">
        الأرقام من `runs` · `run_stages` · `stage_calls` · `brand_brain_fields`. اللي مش مقاس بيقول «مفيش داتا» — مش صفر.
      </p>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><KpiPage /></AuthGuard>;
}
