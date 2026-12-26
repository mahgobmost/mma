"use client";
// The AI fills the brain. Nothing here asks him to type: a press generates the missing fields
// with the model, and each one shows its confidence and the evidence it stood on, with an
// «عدّل» control for the field he wants to change.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { fieldLabel } from "@/lib/brand-brain/labels";
import { toArabicDigits } from "@/lib/text/digits";
import { sentence } from "@/lib/ui/messages";

type Row = { field: string; value: string; tag: string; source: string | null; reason: string | null };

function Generate() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const projectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";

  const load = useCallback(async () => {
    if (!projectId) { setError("اللينك ناقص — لازم يكون فيه ?id=<المشروع>."); return; }
    const sb = supabase();
    const { data, error: readError } = await sb
      .from("brand_brain_fields")
      .select("section_key,field_key,value,tag,source,reason:missing_question")
      .eq("project_id", projectId)
      .in("tag", ["INFERENCE", "ASSUMPTION"])
      .is("deleted_at", null)
      .limit(200);
    if (readError) { setError(readError.message); return; }
    setRows(((data ?? []) as Array<{ section_key: string; field_key: string; value: unknown; tag: string; source: string | null }>).map((r) => ({
      field: `${r.section_key}.${r.field_key}`,
      value: typeof r.value === "string" ? r.value : r.value === null ? "" : JSON.stringify(r.value),
      tag: r.tag,
      source: r.source,
      reason: null,
    })));
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  async function generate() {
    setBusy(true); setError(null); setNote(null);
    try {
      const sb = supabase();
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/brain/generate", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ projectId }) });
      const body = (await res.json()) as { ok?: boolean; code?: string; message?: string; generated?: number; asked?: number; skipped?: number; warning?: string };
      if (!res.ok || !body.ok) { setError(sentence(body.code, body.message)); return; }
      setNote(`اتولّد ${body.generated} من ${body.asked} حقل${body.skipped ? ` · ${body.skipped} الموديل قال إنه مش قادر يستنتجه من الأدلة` : ""}${body.warning ? ` · ${body.warning}` : ""}.`);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function save(field: string, value: string, row: Row) {
    if (!value.trim()) return;
    setBusy(true); setError(null);
    try {
      const sb = supabase();
      const [section, ...rest] = field.split(".");
      const { error: writeError } = await sb.rpc("bb_write", {
        p_project: projectId,
        p_section: section,
        p_field: rest.join("."),
        p_item: "default",
        p_value: value.trim(),
        p_tag: row.tag,
        p_source: `${row.source ?? ""} — عدّله المالك`.trim(),
        p_confidence: "high",
        p_reason: "المالك عدّل قيمة مولّدة",
        p_author: "owner",
      });
      if (writeError) { setError(writeError.message); return; }
      setNote(`اتعدّل ${field}.`);
      setEdits((e) => ({ ...e, [field]: "" }));
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="توليد البرين">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {note && <p className="mb-4 border border-line px-3 py-2 text-xs">{note}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button onClick={generate} disabled={busy} className="btn btn-primary">{busy ? "بيولّد…" : "ولّد الحقول الناقصة بالـAI"}</button>
        <span className="text-xs text-muted">الموديل بيستنتج من أدلة البرين المسجلة، وكل حقل بيطلع بثقته وأساسه. مفيش خانة مطلوب منك تملأها.</span>
      </div>

      <section className="border border-line p-4">
        <h2 className="mb-2 text-sm font-semibold">حقول مولّدة ({rows.length})</h2>
        {rows.length === 0 && <p className="text-xs text-muted">مفيش حقول مولّدة لسه. اضغط الزرار فوق.</p>}
        <div className="space-y-2">
          {rows.map((row) => (
            <article key={row.field} className="border border-line px-3 py-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold">{fieldLabel(row.field)}</h3>
                  <p className="text-[10px] text-muted">{row.field}</p>
                </div>
                <span className="text-xs text-muted">{row.tag === "INFERENCE" ? "استنتاج" : "افتراض — عدّله لو غلط"}</span>
              </div>
              <p className="mt-1 text-xs">{toArabicDigits(row.value)}</p>
              {row.source && <p className="mt-1 text-xs text-muted">المصدر: {row.source}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  className="min-w-[220px] flex-1 border border-line px-2 py-1 text-xs"
                  placeholder="عدّل القيمة"
                  value={edits[row.field] ?? ""}
                  onChange={(e) => setEdits((x) => ({ ...x, [row.field]: e.target.value }))}
                />
                {(edits[row.field] ?? "").trim() !== "" && (edits[row.field] ?? "").trim() !== row.value.trim() && (
                  <button onClick={() => save(row.field, edits[row.field] ?? "", row)} disabled={busy} className="btn">احفظ التعديل</button>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Generate /></AuthGuard>;
}
