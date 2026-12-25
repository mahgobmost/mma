"use client";
// The CEO dashboard: what the machine did, from the tables that recorded it.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";

type Run = { id: string; status: string; created_at: string; finished_at: string | null };
type Stage = { run_id: string; status: string; score: number | null; agent_key: string; stage_no: number };
type Call = { model: string | null; prompt_tokens: number | null; completion_tokens: number | null; duration_ms: number | null; outcome: string };

function pct(part: number, whole: number) {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

function Card({ title, value, note }: { title: string; value: string; note?: string }) {
  return (
    <div className="border border-line p-3">
      <p className="text-xs text-muted">{title}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

function Dashboard() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [calls, setCalls] = useState<Call[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const [r, s, c] = await Promise.all([
      sb.from("runs").select("id,status,created_at,finished_at").order("created_at", { ascending: false }).limit(50),
      sb.from("run_stages").select("run_id,status,score,agent_key,stage_no").limit(1000),
      sb.from("stage_calls").select("model,prompt_tokens,completion_tokens,duration_ms,outcome").order("created_at", { ascending: false }).limit(1000),
    ]);
    const firstError = r.error ?? s.error ?? c.error;
    if (firstError) setError(firstError.message);
    setRuns((r.data ?? []) as Run[]);
    setStages((s.data ?? []) as Stage[]);
    setCalls((c.data ?? []) as Call[]);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const latest = runs[0];
  const latestStages = latest ? stages.filter((s) => s.run_id === latest.id) : [];
  const done = latestStages.filter((s) => s.status === "done").length;
  const flagged = latestStages.filter((s) => s.status === "flagged").length;
  const pending = latestStages.filter((s) => s.status === "pending").length;
  const tokens = calls.reduce((sum, c) => sum + (c.prompt_tokens ?? 0) + (c.completion_tokens ?? 0), 0);
  const okCalls = calls.filter((c) => c.outcome === "ok").length;
  const avgMs = calls.length > 0 ? Math.round(calls.reduce((sum, c) => sum + (c.duration_ms ?? 0), 0) / calls.length) : 0;
  const models = Array.from(new Set(calls.map((c) => c.model).filter(Boolean))) as string[];
  const weakest = [...latestStages]
    .filter((s) => s.score !== null)
    .sort((a, b) => Number(a.score) - Number(b.score))
    .slice(0, 5);

  return (
    <Shell title="لوحة القيادة">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}

      <section className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card title="تشغيلات" value={String(runs.length)} note={runs.length >= 50 ? "آخر ٥٠" : "كل اللي اتسجل"} />
        <Card title="آخر تشغيلة" value={latest ? latest.status : "مفيش"} note={latest ? new Date(latest.created_at).toLocaleString("ar-EG") : undefined} />
        <Card title="مراحل خلصت" value={`${done} / ${latestStages.length}`} note={`${pct(done, latestStages.length)}%`} />
        <Card title="مراحل معلّمة" value={String(flagged)} note={pending > 0 ? `${pending} لسه مستنية` : "مفيش مستني"} />
      </section>

      <section className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card title="نداءات الموديل" value={String(calls.length)} note={`${okCalls} نجحت · ${calls.length - okCalls} فشلت`} />
        <Card title="توكِنات" value={tokens.toLocaleString("ar-EG")} note="مجموع دخل + خرج" />
        <Card title="متوسط النداء" value={`${(avgMs / 1000).toFixed(1)}ث`} note="من أول نداء لآخره" />
        <Card title="موديلات" value={String(models.length)} note={models.join(" · ") || "مفيش"} />
      </section>

      <section className="border border-line p-4">
        <h2 className="mb-2 text-sm font-semibold">أضعف ٥ مراحل في آخر تشغيلة</h2>
        {weakest.length === 0 && <p className="text-xs text-muted">مفيش درجات متسجلة لآخر تشغيلة.</p>}
        <ul className="space-y-1 text-xs">
          {weakest.map((s) => (
            <li key={`${s.run_id}-${s.stage_no}`} className="flex items-baseline justify-between border-b border-line py-1">
              <span>{s.stage_no}. {s.agent_key}</span>
              <span className="tabular-nums">{s.score}/١٠ · {s.status}</span>
            </li>
          ))}
        </ul>
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Dashboard /></AuthGuard>;
}
