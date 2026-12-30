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
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Skeleton } from "@/components/ui/kit";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

/** What a stored value says when it is not a string: words, not a serialised object. */
function readableValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return toArabicDigits(String(value));
  if (Array.isArray(value)) {
    const parts = value
      .map((item) =>
        item && typeof item === "object"
          ? Object.values(item as Record<string, unknown>).filter((v) => v !== null && v !== undefined && v !== "").slice(0, 3).join(" — ")
          : readableValue(item),
      )
      .filter(Boolean);
    return parts.length ? `${toArabicDigits(String(parts.length))} بند: ${parts.slice(0, 3).join(" · ")}` : "مفيش بنود";
  }
  const entries = Object.values(value as Record<string, unknown>).filter((v) => v !== null && v !== undefined && v !== "");
  return entries.length ? entries.slice(0, 4).map((v) => readableValue(v)).filter(Boolean).join(" · ") : "";
}

type Row = { field: string; value: string; tag: string; source: string | null; reason: string | null };

function Generate() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const projectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";

  const load = useCallback(async () => {
    if (!projectId) {
      setError("الصفحة محتاجة مشروع — افتحها من شاشة المشاريع.");
      setLoading(false);
      return;
    }
    setLoading(true);
    const sb = supabase();
    const { data, error: readError } = await sb
      .from("brand_brain_fields")
      .select("section_key,field_key,value,tag,source,reason:missing_question")
      .eq("project_id", projectId)
      .in("tag", ["INFERENCE", "ASSUMPTION"])
      .is("deleted_at", null)
      .limit(200);
    if (readError) { setError(humanError(readError)); setLoading(false); return; }
    setRows(((data ?? []) as Array<{ section_key: string; field_key: string; value: unknown; tag: string; source: string | null }>).map((r) => ({
      field: `${r.section_key}.${r.field_key}`,
      value: readableValue(r.value),
      tag: r.tag,
      source: r.source,
      reason: null,
    })));
    setLoading(false);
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
      setNote(`اتولّد ${toArabicDigits(String(body.generated ?? 0))} من ${toArabicDigits(String(body.asked ?? 0))} حقل${body.skipped ? ` · ${toArabicDigits(String(body.skipped))} الموديل قال إنه مش قادر يستنتجه من الأدلة` : ""}${body.warning ? ` · ${body.warning}` : ""}.`);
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
      if (writeError) { setError(humanWriteError(writeError)); return; }
      setNote(`اتعدّل: ${fieldLabel(field)}.`);
      setEdits((current) => ({ ...current, [field]: "" }));
      await load();
    } finally {
      setBusy(false);
    }
  }

  const assumptions = rows.filter((row) => row.tag === "ASSUMPTION").length;

  return (
    <AuthGuard>
      <Shell title="توليد البرين">
        <PageHeader
          eyebrow="البراند"
          title="توليد البرين"
          description="الموديل بيستنتج الحقول الناقصة من أدلة البرين المسجّلة، وكل حقل بيطلع بثقته وبأساسه. مفيش خانة مطلوب منك تملأها — وكل حقل تقدر تعدّله."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(rows.length))} حقل مولّد`}</Badge>}
              {assumptions ? <Badge tone="warning">{`${toArabicDigits(String(assumptions))} افتراض`}</Badge> : null}
              <Button kind="secondary" onClick={() => void load()} loading={loading}>حدّث</Button>
              <Button onClick={() => void generate()} loading={busy}>ولّد الحقول الناقصة</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}
          {note ? <Banner tone="success">{note}</Banner> : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={90} />
              <Skeleton height={90} />
            </div>
          ) : (
            <Card title="حقول مولّدة" description="الاستنتاج بيتقبل، والافتراض بيتقال — وعدّل اللي مش مظبوط.">
              {rows.length === 0 ? (
                <EmptyState
                  art="generic"
                  title="مفيش حقول مولّدة لسه"
                  description="اضغط «ولّد الحقول الناقصة» وهتلاقي هنا كل حقل استنتجه الموديل، بثقته وبأساسه، وجنب كل واحد خانة تعديل."
                  action={<Button onClick={() => void generate()} loading={busy}>ولّد الحقول الناقصة</Button>}
                />
              ) : (
                <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                  {rows.map((row) => {
                    const draft = edits[row.field] ?? "";
                    const changed = draft.trim() !== "" && draft.trim() !== row.value.trim();
                    return (
                      <div key={row.field} style={{ display: "grid", gap: 8, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)", minWidth: 0 }}>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
                          <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{fieldLabel(row.field)}</strong>
                          <Badge tone={row.tag === "INFERENCE" ? "info" : "warning"}>{row.tag === "INFERENCE" ? "استنتاج" : "افتراض — عدّله لو غلط"}</Badge>
                        </div>
                        <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>{toArabicDigits(row.value)}</span>
                        {row.source ? (
                          <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{`المصدر: ${row.source}`}</span>
                        ) : null}
                        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", alignItems: "end" }}>
                          <Input label="عدّل القيمة" value={draft} onChange={(next) => setEdits((current) => ({ ...current, [row.field]: next }))} placeholder={row.value.slice(0, 40)} />
                          <Button kind="secondary" disabled={!changed || busy} onClick={() => void save(row.field, draft, row)} full>احفظ التعديل</Button>
                        </div>
                      </div>
                    );
                  })}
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
  return <AuthGuard><Generate /></AuthGuard>;
}
