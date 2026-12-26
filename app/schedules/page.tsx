"use client";
// The scheduler screen: what runs on its own, how often, when it is next due, and a way to run the
// due ones now. The arithmetic lives in lib/jobs/schedule.ts; this screen only shows and edits rows.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { chosenWorkspace, listWorkspaces, pickActive } from "@/lib/workspaces/active";
import { advance, type Cadence } from "@/lib/jobs/schedule";
import { Card, DataTable } from "@/components/ui";

type Row = {
  id: string;
  kind: string;
  cadence: Cadence;
  enabled: boolean;
  next_run_at: string;
  last_run_at: string | null;
  timezone: string;
};

const KINDS = [
  "weekly_optimization",
  "competitor_scan",
  "trend_scan",
  "brand_health",
  "campaign_audit",
  "analytics_refresh",
  "report_generation",
  "knowledge_sync",
];

const CADENCES: Cadence[] = ["hourly", "daily", "weekly", "monthly"];

function SchedulesPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{ kind: string; cadence: Cadence }>({ kind: KINDS[0]!, cadence: "weekly" });

  const load = useCallback(async () => {
    const sb = supabase();
    const read = await sb.from("schedules").select("id,kind,cadence,enabled,next_run_at,last_run_at,timezone").order("next_run_at", { ascending: true }).limit(100);
    if (read.error) setError(read.error.message);
    else setRows((read.data ?? []) as Row[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    setBusy(true);
    setError(null);
    const sb = supabase();
    const session = await sb.auth.getSession();
    const userId = session.data.session?.user.id ?? null;
    // The schedule belongs to the caller's workspace; the project is optional and left empty here.
    const { rows: workspaces, error: wsError } = await listWorkspaces(sb as unknown as Parameters<typeof listWorkspaces>[0]);
    const workspaceId = pickActive(workspaces, chosenWorkspace());
    if (wsError || !workspaceId) {
      setBusy(false);
      setError(wsError ?? "مفيش مساحة عمل.");
      return;
    }
    const ws = { id: workspaceId, organization_id: workspaces.find((row) => row.id === workspaceId)?.organization_id ?? "" };
    const write = await sb.from("schedules").insert({
      workspace_id: ws.id,
      organization_id: ws.organization_id,
      kind: draft.kind,
      cadence: draft.cadence,
      next_run_at: advance(new Date(), draft.cadence).toISOString(),
      created_by: userId,
    });
    setBusy(false);
    if (write.error) setError(write.error.message);
    else {
      setNote("الجدول اتضاف.");
      void load();
    }
  };

  const toggle = async (row: Row) => {
    const sb = supabase();
    const write = await sb.from("schedules").update({ enabled: !row.enabled }).eq("id", row.id);
    if (write.error) setError(write.error.message);
    else void load();
  };

  const tick = async () => {
    setBusy(true);
    const sb = supabase();
    const session = await sb.auth.getSession();
    const token = session.data.session?.access_token ?? "";
    const response = await fetch("/api/schedules/tick", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    setBusy(false);
    setNote(body.message ?? "اتنفّذ.");
    void load();
  };

  return (
    <AuthGuard>
      <Shell
        title="المجدول"
        actions={
          <button className="btn" onClick={() => void tick()} disabled={busy}>
            نفّذ المستحق دلوقتي
          </button>
        }
      >
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {note && <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>{note}</p>}

        <Card title="جدول جديد" note="الجدول بيحوّل نفسه لشغلانة في الطابور لما ييجي وقته.">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <select className="field-input" value={draft.kind} onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value }))}>
              {KINDS.map((kind) => (
                <option key={kind} value={kind}>{kind}</option>
              ))}
            </select>
            <select className="field-input" value={draft.cadence} onChange={(e) => setDraft((d) => ({ ...d, cadence: e.target.value as Cadence }))}>
              {CADENCES.map((cadence) => (
                <option key={cadence} value={cadence}>{cadence}</option>
              ))}
            </select>
            <button className="btn" onClick={() => void add()} disabled={busy}>ضيف</button>
          </div>
        </Card>

        <div style={{ height: 12 }} />

        <Card title="الجداول">
          <DataTable
            rows={rows as unknown as Record<string, unknown>[]}
            rowKey={(row) => String(row.id)}
            empty="مفيش جداول — ضيف واحد فوق."
            columns={[
              { key: "kind", title: "النوع" },
              { key: "cadence", title: "التكرار" },
              { key: "next_run_at", title: "الجاي", render: (row) => new Date(String(row.next_run_at)).toLocaleString("ar-EG") },
              { key: "last_run_at", title: "آخر تشغيل", render: (row) => (row.last_run_at ? new Date(String(row.last_run_at)).toLocaleString("ar-EG") : "—") },
              { key: "enabled", title: "مفعّل", render: (row) => (row.enabled ? "أيوه" : "لأ") },
              {
                key: "toggle",
                title: "",
                render: (row) => (
                  <button className="btn btn-quiet" style={{ fontSize: 11, padding: "2px 8px" }} onClick={() => void toggle(row as unknown as Row)}>
                    {row.enabled ? "وقّف" : "شغّل"}
                  </button>
                ),
              },
            ]}
          />
        </Card>

        <div style={{ height: 12 }} />

        <Card title="التشغيل التلقائي" note="محتاج مؤقّت خارجي بينده على /api/schedules/tick في الوقت المحدد.">
          <p className="text-sm">
            الـWorker مش مربوط بـcron trigger لسه. الطريقة الأأمن: إضافة scheduled handler في entry الـworker (بيحتاج ملف entry مخصص مع
            OpenNext)، أو مؤقّت خارجي بينده على المسار بالتوكن. لحد ما ده يتقرر، زرار «نفّذ المستحق دلوقتي» بيعمل نفس الشغل يدويًا.
          </p>
        </Card>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <SchedulesPage />;
}
