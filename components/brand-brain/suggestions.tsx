"use client";
// «النظام لقى ٧ اقتراح — راجعهم»: مجموعة واحدة فوق، مش حيطة.
//
// التشغيل بيكتشف حاجات بتخص البراند برين وبيحفظها في `brain_suggestions` (0288). قبل كده كانت بترجع في رد
// الـAPI وبتضيع مع أول تحديث للصفحة. الشكل هنا مقصود: مجموعة مقفولة بتقول العدد، والقايمة بتتفتح لما
// المستخدم يطلبها، وكل اقتراح سطر واحد (الحقل · الحالي · المقترح · الوسم والثقة · مصدره)، والقيم اللي
// المستخدم كتبها بإيده في قسم منفصل لأن النظام مايكتبش فوقها.
//
// الشاشة **مابتقفلش البراند برين**: الحقول بتفضل مفتوحة للكتابة بالإيد تحت المجموعة دي.
import { useCallback, useEffect, useState } from "react";
import { Badge, Banner, Button } from "../ui/kit";
import { supabase } from "@/lib/supabase";
import { humanWriteError } from "@/lib/ui/error-text";
import { REQUIRED_FIELDS } from "@/lib/brand/required-fields";

type Row = {
  id: string;
  field_key: string;
  field_label_ar: string | null;
  current_value: string | null;
  suggested_value: string;
  tag: string | null;
  confidence: number | null;
  source_note: string | null;
  created_at: string;
};

const TAG_LABEL: Record<string, string> = { fact: "حقيقة", inference: "استنتاج", assumption: "افتراض", missing: "ناقص" };
const REQUIRED = new Set<string>(REQUIRED_FIELDS.map((need) => need.field));

/** الحقول اللي التشغيل بيقوم عليها الأول، وبعدها الباقي — الاقتراح اللي بيفرق بيتقرا الأول. */
function byImpact(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => {
    const weight = (row: Row) => (REQUIRED.has(row.field_key) ? 0 : 1);
    if (weight(a) !== weight(b)) return weight(a) - weight(b);
    return a.field_key.localeCompare(b.field_key);
  });
}

export function BrainSuggestions({ projectId, onApplied }: { projectId: string; onApplied?: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: readError } = await supabase()
      .from("brain_suggestions")
      .select("id,field_key,field_label_ar,current_value,suggested_value,tag,confidence,source_note,created_at")
      .eq("project_id", projectId)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(200);
    if (readError) {
      setError("مقدرناش نقرا الاقتراحات — جرّب تحديث الصفحة.");
      return;
    }
    setRows((data ?? []) as Row[]);
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  /** قرار على صف واحد. الكتابة بتقرا الصف الراجع: الرفض بيرجع صفر صفوف ومن غير خطأ. */
  async function decide(row: Row, accept: boolean) {
    setBusy(row.id);
    setError(null);
    setDone(null);
    try {
      const session = (await supabase().auth.getSession()).data.session;
      if (!session) {
        setError("الجلسة انتهت — سجّل دخول تاني.");
        return;
      }
      let userTag: string | null = null;
      if (accept) {
        const at = row.field_key.indexOf(".");
        const section = row.field_key.slice(0, at);
        const key = row.field_key.slice(at + 1);
        // قبول اقتراح بيغيّر النص، مش بيغيّر حقيقة المستخدم: لو الحقل مكتوب بإيده، الوسم بتاعه هو اللي
        // بيفضل — الاقتراح مايخفّضش تصنيف حقل التاجر. وسم الاقتراح بيتعرض جنبه، والقرار قراره.
        const existing = await supabase()
          .from("brand_brain_fields")
          .select("tag,author")
          .eq("project_id", projectId)
          .eq("section_key", section)
          .eq("field_key", key)
          .is("deleted_at", null)
          .maybeSingle();
        const kept = existing.data as { tag?: string | null; author?: string | null } | null;
        userTag = kept?.author === "user" && kept?.tag ? String(kept.tag) : null;
        const { error: writeError } = await supabase().rpc("bb_write", {
          p_project: projectId,
          p_section: section,
          p_field: key,
          p_item: "default",
          p_value: row.suggested_value,
          p_tag: userTag ?? (row.tag ?? "inference").toUpperCase(),
          p_source: row.source_note,
          p_confidence: row.confidence,
          p_reason: userTag ? "موافقة على اقتراح — الوسم بتاع المستخدم زي ما هو" : "موافقة على اقتراح من تشغيل",
          p_author: "user",
        });
        if (writeError) {
          setError(humanWriteError(writeError, `«${row.field_label_ar ?? row.field_key}» ماتكتبش — جرّب تاني.`));
          return;
        }
      }
      const { data: wrote, error: decideError } = await supabase()
        .from("brain_suggestions")
        .update({ status: accept ? "accepted" : "rejected", decided_by: session.user.id, decided_at: new Date().toISOString() })
        .eq("id", row.id)
        .eq("status", "pending")
        .select("id");
      if (decideError || !((wrote ?? []) as unknown[]).length) {
        setError(humanWriteError(decideError, "القرار ماتسجلش — جرّب تاني."));
        return;
      }
      setRows((current) => current.filter((item) => item.id !== row.id));
      // القيمة بتتغير في صمت من غير السطر ده — والتاجر بيدوس ومش عارف إذا حصل حاجة.
      setDone(
        accept
          ? `اتحفظ: «${row.field_label_ar ?? row.field_key}» اتكتب في البراند برين${userTag ? "، ووسمك زي ما هو" : ""}`
          : `اترفض: «${row.field_label_ar ?? row.field_key}» فضل زي ما هو`,
      );
      if (accept) onApplied?.();
    } finally {
      setBusy(null);
    }
  }

  /** القرار الجماعي: كل الاقتراحات في نفس القسم، واحد واحد — أي رفض بيوقف ويقول سببه. */
  async function decideAll(group: Row[], accept: boolean) {
    for (const row of group) {
      await decide(row, accept);
      if (error) return;
    }
  }

  if (rows.length === 0) return null;
  const ordered = byImpact(rows);
  // الحقل اللي كان فيه قيمة وقت الاقتراح: دي القيم اللي المستخدم كتبها بإيده أو حاجة قديمة — تتفرّج،
  // ماتتكتبش فوقها من غير قرار.
  const withValue = ordered.filter((row) => (row.current_value ?? "").trim() !== "");
  const empty = ordered.filter((row) => (row.current_value ?? "").trim() === "");
  const groups: Array<{ title: string; note: string; items: Row[] }> = [
    { title: "حقول فاضية", note: "النظام لقى قيمة للحقول دي.", items: empty },
    { title: "مش بنكتب فوق حاجة كتبتها", note: "الحقول دي فيها قيمة بالفعل — دي اقتراحات بس، والقرار قرارك.", items: withValue },
  ].filter((group) => group.items.length > 0);

  return (
    <section style={{ display: "grid", gap: 10, padding: "12px 14px", borderRadius: "var(--radius-card)", border: "1px solid var(--border-default)", background: "var(--surface-card)" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <Badge tone="neutral">{`${ordered.length} اقتراح`}</Badge>
        <strong style={{ fontSize: "var(--text-14)" }}>{`النظام لقى ${ordered.length} اقتراح للبراند برين`}</strong>
        <Button kind="secondary" onClick={() => setOpen((value) => !value)}>{open ? "اقفلهم" : "راجعهم"}</Button>
      </div>
      {error ? <Banner tone="error" title="ماحصلش">{error}</Banner> : null}
      {done ? <Banner tone="success">{done}</Banner> : null}
      {open
        ? groups.map((group) => (
            <div key={group.title} style={{ display: "grid", gap: 8, borderTop: "1px solid var(--border-hair)", paddingTop: 10 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <strong style={{ fontSize: "var(--text-13)" }}>{group.title}</strong>
                <span style={{ fontSize: "var(--text-12)", color: "var(--text-secondary)" }}>{group.note}</span>
                <Button kind="secondary" loading={busy !== null} disabled={busy !== null} data-why={busy !== null ? "فيه قرار بيتسجل دلوقتي" : undefined} onClick={() => void decideAll(group.items, true)}>
                  اقبل كل الاقتراحات في القسم ده
                </Button>
                <Button kind="secondary" loading={busy !== null} disabled={busy !== null} data-why={busy !== null ? "فيه قرار بيتسجل دلوقتي" : undefined} onClick={() => void decideAll(group.items, false)}>
                  ارفضهم
                </Button>
              </div>
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
                {group.items.map((row) => (
                  <li key={row.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: "var(--text-13)", borderTop: "1px solid var(--border-hair)", paddingTop: 6 }}>
                    <strong>{row.field_label_ar ?? row.field_key}</strong>
                    <span style={{ color: "var(--text-secondary)" }}>{row.current_value ? `${row.current_value} ← ` : "فاضي ← "}</span>
                    <span>{row.suggested_value}</span>
                    <Badge tone="neutral">{TAG_LABEL[row.tag ?? ""] ?? row.tag ?? "استنتاج"}</Badge>
                    {row.confidence !== null ? <span style={{ color: "var(--text-secondary)" }}>{`ثقة ${row.confidence}%`}</span> : null}
                    {row.source_note ? <span style={{ color: "var(--text-muted)" }}>{`المصدر: ${row.source_note}`}</span> : null}
                    <Button kind="secondary" loading={busy === row.id} disabled={busy !== null} data-why={busy !== null ? "فيه قرار بيتسجل دلوقتي" : undefined} onClick={() => void decide(row, true)}>
                      اقبل
                    </Button>
                    <Button kind="secondary" loading={busy === row.id} disabled={busy !== null} data-why={busy !== null ? "فيه قرار بيتسجل دلوقتي" : undefined} onClick={() => void decide(row, false)}>
                      ارفض
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ))
        : null}
    </section>
  );
}
