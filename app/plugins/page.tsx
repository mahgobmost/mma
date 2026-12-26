"use client";
// Plugins: a capability outside the chain, switched on when it is actually connected.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { WIRED_KINDS, pluginProblems, pluginSummary, runnable, type PluginRow } from "@/lib/plugins/registry";

type Plugin = { id: string; key: string; name: string; kind: string; description: string | null; enabled: boolean; is_builtin: boolean; config: Record<string, unknown> | null };
type Run = { id: string; plugin_id: string; ok: boolean; duration_ms: number | null; error_text: string | null; created_at: string };

const KIND_LABEL: Record<string, string> = { source: "مصدر", channel: "قناة", tool: "أداة", exporter: "تصدير" };
const KIND_READY: Record<string, string> = {
  source: "بيقرا برين البراند ويرجّع نسبة الامتلاء الحقيقية.",
  exporter: "بيرجّع لينك تقرير آخر تشغيلة.",
  channel: "لسه مش موصول بمزوّد — لو شغّلته هيسجل فشل بالسبب.",
  tool: "لسه مش موصول بمزوّد — لو شغّلته هيسجل فشل بالسبب.",
};

function Plugins() {
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [form, setForm] = useState({ key: "", name: "", kind: "source", description: "" });

  const load = useCallback(async () => {
    const sb = supabase();
    const [p, r] = await Promise.all([
      sb.from("plugins").select("id,key,name,kind,description,enabled,is_builtin,config").is("deleted_at", null).order("created_at"),
      sb.from("plugin_runs").select("id,plugin_id,ok,duration_ms,error_text,created_at").order("created_at", { ascending: false }).limit(20),
    ]);
    const first = p.error ?? r.error;
    if (first) setError(first.message);
    setPlugins((p.data ?? []) as Plugin[]);
    setRuns((r.data ?? []) as Run[]);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function call(method: "POST" | "PATCH", payload: Record<string, unknown>) {
    setBusy(String(payload.id ?? "new")); setError(null); setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return null; }
      const res = await fetch("/api/plugins", { method, headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
      const body = (await res.json()) as { ok?: boolean; code?: string; message?: string; output?: unknown; error?: string | null; durationMs?: number };
      if (!res.ok && body.code !== undefined) { setError(`${body.code}: ${body.message ?? "فشل."}`); await load(); return null; }
      await load();
      return body;
    } finally {
      setBusy(null);
    }
  }

  async function run(p: Plugin) {
    const body = await call("POST", { action: "run", id: p.id });
    if (!body) return;
    if (body.ok) setNote(`${p.name}: نجح في ${body.durationMs}مللي — ${JSON.stringify(body.output)}`);
    else setNote(`${p.name}: فشل — ${body.error ?? "بلا سبب مسجل"}`);
  }

  return (
    <Shell title="البلاگنز">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {note && <p className="mb-4 border border-line px-3 py-2 text-xs break-all">{note}</p>}

      <section className="mb-6 border border-line p-4">
        <h2 className="mb-2 text-sm font-semibold">بلاگن جديد</h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs">المفتاح
            <input className="mt-1 w-40 border border-line px-2 py-1" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} placeholder="brand-brain-source" />
          </label>
          <label className="min-w-[160px] flex-1 text-xs">الاسم
            <input className="mt-1 w-full border border-line px-2 py-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مصدر برين البراند" />
          </label>
          <label className="text-xs">النوع
            <select className="mt-1 border border-line px-2 py-1" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              {Object.entries(KIND_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <button
            onClick={async () => { const body = await call("POST", { ...form }); if (body) setNote("اتسجل مقفول — افتحه لما تكون واصل."); }}
            disabled={busy !== null}
            className="btn btn-primary"
          >ضيف</button>
        </div>
        <p className="mt-2 text-xs text-muted">{KIND_READY[form.kind]}</p>
      </section>

      <section className="mb-6 border border-line p-4">
        <h2 className="mb-2 text-sm font-semibold">المسجلين ({plugins.length})</h2>
        {plugins.length === 0 && <p className="text-xs text-muted">مفيش بلاگنز. ضيف واحد فوق.</p>}
        <div className="space-y-2">
          {plugins.map((p) => {
            const last = runs.find((r) => r.plugin_id === p.id);
            return (
              <article key={p.id} className="border border-line px-3 py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold">{p.name} <span className="text-xs text-muted">· {KIND_LABEL[p.kind] ?? p.kind} · {p.key}</span></h3>
                  <span className="text-xs">{p.enabled ? "مفتوح" : "مقفول"}{last ? ` · آخر نداء ${last.ok ? "نجح" : "فشل"}` : " · ما اشتغلش"}</span>
                </div>
                {(() => {
                  // The registry's judgement, not a guess from the row: kind wired, config safe, and open.
                  const summary = pluginSummary(p as PluginRow);
                  const color = summary.tone === "bad" ? "var(--destructive)" : summary.tone === "warn" ? "#b45309" : undefined;
                  const details = pluginProblems(p as PluginRow).map((problem) => problem.message).join(" · ");
                  return (
                    <p className="mt-1 text-xs" style={{ color }} title={details}>
                      {summary.label}
                      {(WIRED_KINDS as string[]).includes(p.kind) ? "" : " · النوع ده مسجّل ومش موصول بمزوّد"}
                    </p>
                  );
                })()}
                {p.description && <p className="mt-1 text-xs text-muted">{p.description}</p>}
                {last && !last.ok && last.error_text && <p className="mt-1 text-xs" style={{ color: "var(--destructive)" }}>{last.error_text}</p>}
                <div className="mt-2 flex gap-2">
                  <button onClick={() => call("PATCH", { id: p.id, enabled: !p.enabled })} disabled={busy !== null} className="btn">{p.enabled ? "اقفله" : "افتحه"}</button>
                  <button
                    onClick={() => run(p)}
                    disabled={busy !== null || !runnable(p as PluginRow).ok}
                    title={runnable(p as PluginRow).reason ?? ""}
                    className="btn"
                  >{busy === p.id ? "بيجري…" : "شغّله"}</button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="border border-line p-4">
        <h2 className="mb-2 text-sm font-semibold">آخر النداءات ({runs.length})</h2>
        {runs.length === 0 && <p className="text-xs text-muted">مفيش نداءات متسجلة.</p>}
        <ul className="space-y-1 text-xs">
          {runs.map((r) => (
            <li key={r.id} className="flex items-baseline justify-between gap-2 border-b border-line py-1">
              <span>{plugins.find((p) => p.id === r.plugin_id)?.name ?? r.plugin_id.slice(0, 8)} · {r.ok ? "نجح" : "فشل"}</span>
              <span className="tabular-nums text-muted">{r.duration_ms ?? 0}مللي · {new Date(r.created_at).toLocaleTimeString("ar-EG")}</span>
            </li>
          ))}
        </ul>
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Plugins /></AuthGuard>;
}
