"use client";
// The short form: only the fields that block work, each with why it is asked, what depends on
// it, and a suggestion from his own pages he can accept with one press.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { ESSENTIAL, missingEssential, suggestFor } from "@/lib/brain/ask";

type Field = { section_key: string; field_key: string; value: unknown };

function Ask() {
  const [brain, setBrain] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const projectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";

  const load = useCallback(async () => {
    if (!projectId) { setError("اللينك ناقص — لازم يكون فيه ?id=<المشروع>."); return; }
    const sb = supabase();
    const { data, error: readError } = await sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", projectId).is("deleted_at", null);
    if (readError) { setError(readError.message); return; }
    const map: Record<string, string> = {};
    for (const row of (data ?? []) as Field[]) {
      const text = typeof row.value === "string" ? row.value : row.value === null ? "" : JSON.stringify(row.value);
      map[`${row.section_key}.${row.field_key}`] = text;
    }
    setBrain(map);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  const missing = useMemo(() => missingEssential(brain), [brain]);

  async function save(field: string, value: string, fromSuggestion: boolean) {
    if (!value.trim()) { setError("اكتب قيمة الأول."); return; }
    setBusy(field); setError(null); setNote(null);
    try {
      const sb = supabase();
      const [section, ...rest] = field.split(".");
      const { error: writeError } = await sb.rpc("bb_write", {
        p_project: projectId,
        p_section: section,
        p_field: rest.join("."),
        p_item: "default",
        p_value: value.trim(),
        p_tag: "FACT",
        p_source: fromSuggestion ? "اقتراح من صفحاته — أكّده المالك" : "بقرار المالك من الفورم",
        p_confidence: "high",
        p_reason: "قرار المالك — الحقل ده مفيش منه مفر",
        p_author: "owner",
      });
      if (writeError) { setError(writeError.message); return; }
      setNote(`اتسجل ${field}.`);
      setDrafts((d) => ({ ...d, [field]: "" }));
      await load();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Shell title="اللي محتاج منك">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {note && <p className="mb-4 border border-line px-3 py-2 text-xs">{note}</p>}
      <p className="mb-4 text-xs text-muted">{missing.length} حقل من {ESSENTIAL.length} لسه محتاجك — الباقي اتعبأ من صفحاتك أو مش ضروري.</p>

      <div className="space-y-3">
        {missing.map((item) => {
          const suggestion = suggestFor(item.field, brain);
          return (
            <article key={item.field} className="border border-line p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold">{item.field}</h3>
                <span className="text-xs text-muted">بيعتمد عليه: {item.unlocks}</span>
              </div>
              <p className="mt-1 text-xs">{item.why}</p>
              {suggestion ? (
                <div className="mt-2 border border-line p-2">
                  <p className="text-xs text-muted">اقتراح من صفحاتك — {suggestion.evidence}</p>
                  <p className="mt-1 text-xs">{suggestion.value}</p>
                  <button onClick={() => save(item.field, suggestion.value, true)} disabled={busy !== null} className="btn btn-primary mt-2">موافق، سجّله</button>
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted">مفيش اقتراح من صفحاتك للحقل ده — محتاج منك انت.</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  className="min-w-[240px] flex-1 border border-line px-2 py-1 text-xs"
                  placeholder="أو اكتب القيمة بنفسك"
                  value={drafts[item.field] ?? ""}
                  onChange={(e) => setDrafts((d) => ({ ...d, [item.field]: e.target.value }))}
                />
                <button onClick={() => save(item.field, drafts[item.field] ?? "", false)} disabled={busy !== null} className="btn">سجّل</button>
              </div>
            </article>
          );
        })}
        {missing.length === 0 && <p className="text-sm">مفيش حقل من اللي مفيش منه مفر ناقص. تمام.</p>}
      </div>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Ask /></AuthGuard>;
}
