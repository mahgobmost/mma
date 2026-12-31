"use client";
// Trying a prompt without touching a run: one call, stored, comparable.
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { sentence } from "@/lib/ui/messages";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Skeleton, Textarea } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";
import { humanWriteError } from "@/lib/ui/error-text";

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
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const { data, error: readError } = await sb
      .from("prompt_runs")
      .select("id,prompt_text,model,output_text,tokens_out,duration_ms,created_at")
      .order("created_at", { ascending: false })
      .limit(20);
    if (readError) setError(humanError(readError));
    else setRuns((data ?? []) as Run[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const [storedNote, setStoredNote] = useState<string | null>(null);

  async function run() {
    if (!prompt.trim()) { setError("اكتب البرومت الأول — مفيش حاجة تتبعت."); return; }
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
      const body = (await res.json()) as { ok?: boolean; text?: string; message?: string; code?: string; stored?: string | null; storedError?: string | null };
      if (!res.ok || !body.ok) { setError(sentence(body.code, body.message)); return; }
      setAnswer(body.text ?? "");
      // The screen says the run is recorded. When it is not, that is said here instead of being left
      // for whoever notices the list is still empty.
      setStoredNote(body.stored ? null : body.storedError ?? "النداء اشتغل بس ماتسجلش.");
      await load();
    } catch (thrown) {
      setError(`التشغيل مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthGuard>
      <Shell title="الملعب">
        <PageHeader
          eyebrow="التشغيل"
          title="الملعب"
          description="اكتب البرومت زي ما هو، وشوف الرد من غير ما تشغّل سلسلة. كل نداء بيتسجل بموديله وتوكناته عشان تقدر تقارن بعدين."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(runs.length))} تجربة · آخر 20`}</Badge>}
              <Button kind="secondary" onClick={() => void load()} loading={loading}>حدّث</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}

          <Card title="برومت واحد" description="النداء بيتسجل تلقائيًا في آخر التجارب تحت.">
            <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
              <Textarea label="البرومت" value={prompt} onChange={setPrompt} rows={6} placeholder="اكتب البرومت هنا…" required />
              <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", alignItems: "end" }}>
                <Input label="الوكيل" value={agentKey} onChange={setAgentKey} placeholder="سيبه فاضي" help="اختياري — كود الوكيل زي ما هو في مكتبة الوكلاء، لو عايز النداء يتحسب على وكيل معيّن." />
                <div style={{ display: "grid", gap: 4 }}>
                  <Button onClick={() => void run()} loading={busy} disabled={!prompt.trim()} full>شغّل</Button>
                  {!prompt.trim() ? <small style={{ fontSize: "var(--text-12)", color: "var(--text-secondary)" }} data-playground-empty>اكتب البرومت الأول — الزرار بيفضل مقفول لحد ما تكتب.</small> : null}
                </div>
              </div>
            </div>
          </Card>

          {answer !== null ? (
            <Card title="المخرج" description="نص الرد كما وصل، من غير تعديل.">
              <pre style={{ margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: "var(--text-13)", lineHeight: 1.9, color: "var(--text-primary)", background: "var(--surface-sunken)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-field)", padding: "var(--space-4)", maxHeight: 460, overflow: "auto" }}>
                {answer}
              </pre>
              {storedNote ? <p style={{ margin: "10px 0 0", fontSize: "var(--text-13)", color: "var(--danger, #b42318)" }} data-playground-stored>{storedNote}</p> : null}
            </Card>
          ) : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={80} />
            </div>
          ) : (
            <Card title="آخر التجارب" description={`${toArabicDigits(String(runs.length))} نداء محفوظ.`}>
              {runs.length === 0 ? (
                <EmptyState
                  art="generic"
                  title="مفيش تجارب مسجلة"
                  description="أول برومت تشغّله هيظهر هنا بموديله وتوكناته وزمنه، وتقدر تقارن بينهم."
                />
              ) : (
                <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                  {runs.map((entry) => (
                    <div key={entry.id} style={{ display: "grid", gap: 6, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)", minWidth: 0 }}>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <span dir="ltr" style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>{entry.model}</span>
                        {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(entry.tokens_out ?? 0))} توكن`}</Badge>}
                        {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(entry.duration_ms ?? 0))} مللي`}</Badge>}
                        <span style={{ marginInlineStart: "auto", fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                          {new Date(entry.created_at).toLocaleString("ar-EG-u-nu-latn")}
                        </span>
                      </div>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{entry.prompt_text.slice(0, 140)}</span>
                      <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", lineHeight: 1.8 }}>{(entry.output_text ?? "").slice(0, 240)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <Suspense fallback={<div style={{ padding: 24 }}><Skeleton width="40%" height={16} /></div>}>
        <Playground />
      </Suspense>
    </AuthGuard>
  );
}
