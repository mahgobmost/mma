"use client";
// المخرجات اللي الوكيل كتبها، جوه المحرر — عشان الصفحة تتكتب من شغل حصل، مش من فراغ.
//
// الملف ده كان مستورد في المحرر (`import OutputsPanel from "./outputs-panel"`) وغير موجود في الريبو
// خالص — يعني البناء كان بيفشل على استيراد لملف مفيش. الشاشة دي بتقفل الفجوة: بتقرا آخر مخرجات
// المشروع من `run_stages` (اللي الوكيل كتبها فعلًا) وبتنقل النص للمحرر بضغطة.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { readActiveProject } from "@/lib/projects/active";
import { Badge, Button, EmptyState, Skeleton } from "@/components/ui/kit";
import { humanError } from "@/lib/ui/error-text";
import { toArabicDigits } from "@/lib/text/digits";

type Row = {
  stage_no: number;
  agent_key: string;
  status: string;
  output: string | null;
  finished_at: string | null;
};

export default function OutputsPanel({ getToken, onClose }: { getToken: () => Promise<string | null>; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const projectId = readActiveProject();
    if (!projectId) {
      setRows([]);
      setLoading(false);
      return;
    }
    // The token is what makes the read an authenticated one; RLS then decides what comes back.
    const token = await getToken();
    if (!token) {
      setError("مفيش جلسة — سجّل دخول الأول.");
      setLoading(false);
      return;
    }
    // Three tables, because the outputs live in the third one: `run_stages` has no `output` and no
    // `project_id`, and `stage_outputs.body` is where the words are. The panel asked for both columns
    // anyway, so every open was a failed read and an empty box.
    const runs = await supabase()
      .from("runs")
      .select("id")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(12);
    if (runs.error) {
      setError(humanError(runs.error));
      setRows([]);
      setLoading(false);
      return;
    }
    const runIds = ((runs.data ?? []) as Array<{ id: string }>).map((run) => run.id);
    if (!runIds.length) {
      setRows([]);
      setLoading(false);
      return;
    }
    const stages = await supabase()
      .from("run_stages")
      .select("id,stage_no,agent_key,status,finished_at")
      .in("run_id", runIds)
      .order("finished_at", { ascending: false })
      .limit(60);
    if (stages.error) {
      setError(humanError(stages.error));
      setRows([]);
      setLoading(false);
      return;
    }
    const stageRows = (stages.data ?? []) as Array<{ id: string; stage_no: number; agent_key: string; status: string; finished_at: string | null }>;
    if (!stageRows.length) {
      setRows([]);
      setLoading(false);
      return;
    }
    const outputs = await supabase()
      .from("stage_outputs")
      .select("run_stage_id,body")
      .in("run_stage_id", stageRows.map((stage) => stage.id))
      .not("body", "is", null)
      .limit(60);
    if (outputs.error) {
      setError(humanError(outputs.error));
      setRows([]);
      setLoading(false);
      return;
    }
    const bodyByStage = new Map(
      ((outputs.data ?? []) as Array<{ run_stage_id: string; body: string | null }>).map((row) => [row.run_stage_id, row.body]),
    );
    setError(null);
    setRows(
      stageRows
        .map((stage) => ({
          stage_no: stage.stage_no,
          agent_key: stage.agent_key,
          status: stage.status,
          output: bodyByStage.get(stage.id) ?? null,
          finished_at: stage.finished_at,
        }))
        .filter((row) => (row.output ?? "").trim() !== ""),
    );
    setLoading(false);
  }, [getToken]);

  useEffect(() => {
    void load();
  }, [load]);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNote("النص اتنسخ — الزقه في الخانة اللي عايزها.");
    } catch {
      setNote("المتصفح رفض النسخ — حدد النص وانسخه بإيدك.");
    }
  }

  return (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <strong style={{ fontSize: "var(--text-sm)", color: "var(--text-primary)" }}>مخرجات التشغيل</strong>
        <Button kind="tertiary" size="sm" onClick={onClose}>رجوع للإعدادات</Button>
      </div>
      {note ? <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{note}</p> : null}
      {error ? <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--danger-text, #b42318)" }}>{error}</p> : null}

      {loading ? (
        <div style={{ display: "grid", gap: 8 }}>
          {[0, 1, 2].map((i) => <Skeleton key={i} height={48} />)}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState title="مفيش مخرجات لسه" description="المخرجات بتظهر هنا أول ما مرحلة تخلص في التشغيل." />
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {rows.map((row) => (
            <div key={`${row.stage_no}-${row.finished_at ?? ""}`} style={{ display: "grid", gap: 6, padding: "10px 12px", borderRadius: "var(--radius-field)", background: "var(--surface-sunken)", border: "1px solid var(--border-hair)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <Badge tone="neutral">{`مرحلة ${toArabicDigits(String(row.stage_no))}`}</Badge>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{row.agent_key}</span>
                <span style={{ marginInlineStart: "auto", fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                  {row.finished_at ? new Date(row.finished_at).toLocaleString("ar-EG-u-nu-latn", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.7, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                {row.output}
              </p>
              <div>
                <Button kind="secondary" size="sm" onClick={() => void copy(row.output ?? "")}>انسخ النص</Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
