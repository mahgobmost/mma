"use client";
// The fourteen steps, as they were delivered: v2, with the critique that made it v2.
//
// A card is complete only when the body carries the risks and the missing-information sections the
// owner requires. A card missing either is marked, not hidden — the same rule as everywhere else:
// what is not finished is named.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { STEPS, type StepKey } from "@/lib/chain/steps";
import { toArabicDigits } from "@/lib/text/digits";

/** The model writes markdown; a card shows reading text, not asterisks and hashes. */
function plain(text: string): string {
  return text
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^\s*[*-]\s+/gm, "• ")
    .replace(/`/g, "");
}

type Row = {
  id: string;
  step: StepKey;
  body: string;
  critique: string | null;
  improvements: string[] | null;
  version: number;
  read_steps: number;
  created_at: string;
};

function Chain() {
  const [rows, setRows] = useState<Row[]>([]);
  const [tab, setTab] = useState<"pages" | "critique">("pages");
  const [error, setError] = useState<string | null>(null);
  const projectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";

  const load = useCallback(async () => {
    if (!projectId) { setError("اللينك ناقص — لازم يكون فيه ?id=<المشروع>."); return; }
    const { data, error: readError } = await supabase()
      .from("chain_runs")
      .select("id,step,body,critique,improvements,version,read_steps,created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true })
      .limit(200);
    if (readError) { setError(readError.message); return; }
    const latest = new Map<StepKey, Row>();
    for (const row of (data ?? []) as Row[]) latest.set(row.step, row);
    setRows(Array.from(latest.values()));
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  const byStep = new Map(rows.map((r) => [r.step, r]));
  const done = STEPS.filter((s) => byStep.has(s.key)).length;
  const complete = STEPS.filter((s) => {
    const row = byStep.get(s.key);
    return row ? /المخاطر/.test(row.body) && /المعلومات الناقصة/.test(row.body) : false;
  }).length;

  return (
    <Shell title="السلسلة الـ١٤">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      <p className="mb-4 text-xs text-muted">
        {toArabicDigits(`${done} من ${STEPS.length} خطوة متخزنة`)} · {toArabicDigits(`${complete} فيها المخاطر والمعلومات الناقصة`)}
      </p>

      <div className="mb-4 flex gap-2">
        <button onClick={() => setTab("pages")} className={`btn ${tab === "pages" ? "btn-primary" : "btn-quiet"}`}>الخطوات</button>
        <button onClick={() => setTab("critique")} className={`btn ${tab === "critique" ? "btn-primary" : "btn-quiet"}`}>النقد والتحسينات</button>
      </div>

      {tab === "pages" ? (
        <div className="space-y-3">
          {STEPS.map((step, i) => {
            const row = byStep.get(step.key);
            const hasRisks = row ? /المخاطر/.test(row.body) : false;
            const hasMissing = row ? /المعلومات الناقصة/.test(row.body) : false;
            const completeRow = hasRisks && hasMissing;
            return (
              <article key={step.key} className="border border-line bg-white px-3 py-3" style={{ borderRadius: 14 }}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold">{toArabicDigits(String(i + 1))}. {step.title}</h3>
                  {row ? (
                    <span className="text-xs text-muted">
                      v{toArabicDigits(String(row.version))} · قرأت {toArabicDigits(String(row.read_steps))} · {toArabicDigits(String(row.body.length))} حرف
                      {!completeRow && <span style={{ color: "var(--destructive)" }}> · ناقص: {!hasRisks ? "المخاطر" : ""} {!hasMissing ? "المعلومات الناقصة" : ""}</span>}
                    </span>
                  ) : (
                    <span className="text-xs" style={{ color: "var(--destructive)" }}>لسه ما اتشغلتش</span>
                  )}
                </div>
                {row ? <p className="mt-2 whitespace-pre-wrap text-xs">{toArabicDigits(plain(row.body).slice(0, 700))}{row.body.length > 700 ? "…" : ""}</p> : <p className="mt-2 text-xs text-muted">{step.question}</p>}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {STEPS.map((step) => {
            const row = byStep.get(step.key);
            if (!row) return null;
            return (
              <article key={step.key} className="border border-line bg-white px-3 py-3" style={{ borderRadius: 14 }}>
                <h3 className="text-sm font-semibold">{step.title}</h3>
                <p className="mt-1 text-xs"><span className="text-muted">النقد: </span>{toArabicDigits(plain(row.critique ?? "—"))}</p>
                <div className="mt-2 text-xs">
                  <span className="text-muted">التحسينات:</span>
                  <ul className="mt-1 list-disc pr-5">
                    {(row.improvements ?? []).map((imp) => <li key={imp}>{toArabicDigits(plain(imp))}</li>)}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Chain /></AuthGuard>;
}
