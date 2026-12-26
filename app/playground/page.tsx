"use client";
// Trying a prompt without touching a run: one call, stored, comparable.
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { sentence } from "@/lib/ui/messages";

type Run = { id: string; prompt_text: string; model: string; output_text: string | null; tokens_out: number | null; duration_ms: number | null; created_at: string };

function Playground() {
  const params = useSearchParams();
  const projectId = params.get("id") ?? "";
  const [prompt, setPrompt] = useState("");
  const [agentKey, setAgentKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);

  const load = useCallback(async () => {
    const sb = supabase();
    const { data, error: readError } = await sb
      .from("prompt_runs")
      .select("id,prompt_text,model,output_text,tokens_out,duration_ms,created_at")
      .order("created_at", { ascending: false })
      .limit(20);
    if (readError) setError(readError.message);
    else setRuns((data ?? []) as Run[]);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function run() {
    if (!prompt.trim()) return;
    setBusy(true); setError(null); setAnswer(null);
    try {
      const sb = supabase();
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/playground", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ prompt, projectId: projectId || undefined, agentKey: agentKey || undefined }),
      });
      const body = (await res.json()) as { ok?: boolean; text?: string; message?: string; code?: string };
      if (!res.ok || !body.ok) { setError(sentence(body.code, body.message)); return; }
      setAnswer(body.text ?? "");
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="الملعب — برومت واحد">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      <section className="mb-6 border border-line p-4">
        <p className="mb-2 text-xs text-muted">اكتب البرومت زي ما هو، والنداء بيتسجل بموديله وتوكّناته عشان تقدر تقارن بعدين.</p>
        <textarea className="h-32 w-full border border-line px-2 py-1 text-sm" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="اكتب البرومت هنا…" />
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="text-xs">الوكيل (اختياري)
            <input className="mt-1 border border-line px-2 py-1" value={agentKey} onChange={(e) => setAgentKey(e.target.value)} placeholder="agent_15" />
          </label>
          <button onClick={run} disabled={busy || !prompt.trim()} className="btn btn-primary">{busy ? "بينادي…" : "شغّل"}</button>
        </div>
        {answer !== null && (
          <div className="mt-3 border border-line p-3">
            <h2 className="mb-1 text-sm font-semibold">المخرج</h2>
            <pre className="whitespace-pre-wrap text-sm">{answer}</pre>
          </div>
        )}
      </section>

      <section className="border border-line p-4">
        <h2 className="mb-2 text-sm font-semibold">آخر التجارب ({runs.length})</h2>
        {runs.length === 0 && <p className="text-xs text-muted">مفيش تجارب مسجلة.</p>}
        <div className="space-y-2">
          {runs.map((r) => (
            <article key={r.id} className="border border-line px-3 py-2 text-sm">
              <div className="mb-1 flex flex-wrap justify-between gap-2 text-xs text-muted">
                <span>{r.model}</span>
                <span>{r.tokens_out ?? "—"} توكن · {r.duration_ms ?? "—"} م.ث</span>
              </div>
              <p className="text-xs text-muted">{r.prompt_text.slice(0, 140)}</p>
              <p className="mt-1 text-sm">{(r.output_text ?? "").slice(0, 240)}</p>
            </article>
          ))}
        </div>
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Suspense fallback={<p className="p-6 text-sm text-muted">بيتحمّل…</p>}><Playground /></Suspense></AuthGuard>;
}
