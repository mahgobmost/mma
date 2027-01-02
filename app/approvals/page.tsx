"use client";
// The approval gate: what waits for the owner's yes, and what was decided. A decision is not a label
// here — approving lets a paused run go on, and rejecting sends the gated stage back for a retry.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { Badge, Banner, Button, EmptyState, PageHeader, Skeleton, Table, Tabs } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

type Approval = {
  id: string;
  type: string;
  status: string;
  payload: { field?: string; note?: string; run_id?: string; stage_no?: number; positioning?: string | null; judge_percent?: number | null } | null;
  created_at: string;
  decided_at: string | null;
  project_id: string;
  projects: { product_name: string } | null;
};

const TYPE_LABELS: Record<string, string> = {
  positioning: "تموضع",
  publish: "نشر",
  spend: "صرف",
  offer_change: "تغيير عرض",
  tag_promotion: "ترقية وسم إلى حقيقة",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "مستني موافقة",
  approved: "معتمد",
  rejected: "مرفوض",
};

function when(value: string): string {
  return new Date(value).toLocaleDateString("ar-EG-u-nu-latn");
}

function Approvals() {
  const router = useRouter();
  const [rows, setRows] = useState<Approval[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("pending");

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase()
      .from("approvals")
      .select("id,type,status,payload,created_at,decided_at,project_id,projects(product_name)")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) setError(humanError(error));
    setRows((data ?? []) as unknown as Approval[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function decide(id: string, status: "approved" | "rejected") {
    setError(null); setNotice(null);
    const row = rows.find((r) => r.id === id);
    const write = await supabase()
      .from("approvals")
      .update({ status, decided_at: new Date().toISOString() })
      .eq("id", id)
      .select("id,status");
    if (write.error) { setError(humanWriteError(write.error)); return; }
    // Zero rows changed is a refusal, not a save: row-level security blocks a write by matching no row,
    // and a PostgREST update that matches nothing is still a success. Reading it back is the only way to
    // know the decision actually landed — a button that says nothing and changes nothing is worse than
    // an error.
    const changed = (write.data ?? []) as Array<{ id?: string; status?: string }>;
    if (!changed.length || changed[0]?.status !== status) {
      setError("القرار ماتسجّلش — إما مفيش صلاحية تعديل على الطلب ده، أو الطلب اتغيّر من تاب تاني. حدّثي وحدّثي القرار.");
      void load();
      return;
    }
    // A run paused at the gate stays paused until somebody decides, so the decision is
    // what moves it: approved lets the chain go on, rejected sends the gated stage back
    // for a retry. Either way the run is never left stopped with no way forward.
    const runId = typeof row?.payload?.run_id === "string" ? row.payload.run_id : null;
    if (runId) {
      // Both writes are read back: the decision is the only thing that moves a paused run, and a refused
      // update answers with no rows and no error — the screen would say «اتعمد» over a run still stopped.
      const resumed = await supabase().from("runs").update({ status: "running", finished_at: null }).eq("id", runId).select("id");
      if (resumed.error) { setError(humanError(resumed.error)); return; }
      if (!((resumed.data ?? []) as unknown[]).length) {
        setError("الطلب اتعمد بس التشغيل مارضيش يكمل — مفيش صف رجع من القاعدة. جرّبي تحديث الصفحة.");
        return;
      }
      const stageNo = typeof row?.payload?.stage_no === "number" ? row.payload.stage_no : null;
      if (status === "rejected" && stageNo !== null) {
        const back = await supabase().from("run_stages").update({ status: "rejected" }).eq("run_id", runId).eq("stage_no", stageNo).select("id");
        if (back.error) { setError(humanError(back.error)); return; }
        if (!((back.data ?? []) as unknown[]).length) {
          setError("الطلب اترفض بس المرحلة ماتغيّرتش — مفيش صف رجع من القاعدة. جرّبي تحديث الصفحة.");
          return;
        }
      }
    }
    // The rail's badge counts what is still waiting for a yes. This decision changes that number, and
    // the shell listens for this event instead of polling, so the badge moves the moment the row does.
    window.dispatchEvent(new Event("mma-counts-change"));
    setNotice(status === "approved" ? "اتعمد الطلب، والتشغيل كمّل من المرحلة اللي بعدها." : "اترفض الطلب، والمرحلة رجعت لإعادة التشغيل.");
    void load();
  }

  const pending = rows.filter((r) => r.status === "pending");
  const decided = rows.filter((r) => r.status !== "pending");

  return (
    <AuthGuard>
      <Shell title="بوابة الموافقة">
        <PageHeader
          eyebrow="التشغيل"
          title="بوابة الموافقة"
          description="كل حاجة بتتطلب موافقتك قبل ما تتنفذ: التموضع، النشر، الصرف، تغيير العرض، وترقية وسم إلى حقيقة. والقرار هنا هو اللي بيحرّك التشغيل، مش مجرد علامة."
          actions={
            <>
              {/* The count is on the tab below, where it also filters. A second copy in the header read
                  as a button that did nothing. */}
              <Button kind="secondary" onClick={() => void load()} loading={loading}>حدّث</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلش">{error}</Banner> : null}
          {notice ? <Banner tone="success">{notice}</Banner> : null}

          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { id: "pending", label: "مستني موافقتك", count: pending.length },
              { id: "decided", label: "اللي اتقرر", count: decided.length },
            ]}
          />

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={52} />
              <Skeleton height={52} />
            </div>
          ) : tab === "pending" ? (
            <Table<Approval>
              rows={pending}
              empty={
                <EmptyState
                  art="generic"
                  title="مفيش حاجة مستنية موافقة"
                  description="أي ترقية وسم أو نشر أو صرف هيظهر هنا قبل ما يتنفذ، وتقرر فيه وقتها."
                  action={<Button kind="secondary" onClick={() => router.push("/outputs")}>شوف المخرجات</Button>}
                />
              }
              columns={[
                {
                  key: "type",
                  label: "النوع",
                  render: (row) => <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{TYPE_LABELS[row.type] ?? "طلب موافقة"}</strong>,
                },
                {
                  key: "project",
                  label: "المشروع",
                  render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{row.projects?.product_name ?? "مشروع"}</span>,
                },
                {
                  key: "field",
                  label: "الحقل",
                  render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>{row.payload?.field ?? "—"}</span>,
                },
                {
                  key: "created_at",
                  label: "اتطلب",
                  width: 130,
                  render: (row) => <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{when(row.created_at)}</span>,
                },
                {
                  key: "decide",
                  label: "",
                  align: "end",
                  width: 180,
                  render: (row) => (
                    <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                      <Button size="sm" onClick={() => void decide(row.id, "approved")}>اعتماد</Button>
                      <Button kind="secondary" size="sm" onClick={() => void decide(row.id, "rejected")}>رفض</Button>
                    </div>
                  ),
                },
              ]}
            />
          ) : (
            <Table<Approval>
              rows={decided}
              empty={
                <EmptyState
                  art="generic"
                  title="مفيش قرارات بعد"
                  description="كل قرار بيتاخد بيتسجل هنا بالتاريخ والحالة، عشان تعرف إيه اللي اتنفذ وإيه اللي اترفض."
                />
              }
              columns={[
                {
                  key: "type",
                  label: "النوع",
                  render: (row) => <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{TYPE_LABELS[row.type] ?? "طلب موافقة"}</strong>,
                },
                {
                  key: "project",
                  label: "المشروع",
                  render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{row.projects?.product_name ?? "مشروع"}</span>,
                },
                {
                  key: "field",
                  label: "الحقل",
                  render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>{row.payload?.field ?? "—"}</span>,
                },
                {
                  key: "status",
                  label: "القرار",
                  width: 130,
                  render: (row) => <Badge tone={row.status === "approved" ? "success" : "error"}>{STATUS_LABELS[row.status] ?? "قرار"}</Badge>,
                },
                {
                  key: "decided_at",
                  label: "اتقرر",
                  width: 130,
                  render: (row) => <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{when(row.decided_at ?? row.created_at)}</span>,
                },
                {
                  key: "open",
                  label: "",
                  align: "end",
                  width: 120,
                  render: (row) =>
                    row.project_id ? (
                      <Button kind="tertiary" size="sm" onClick={() => router.push(`/project/?id=${row.project_id}`)}>افتح المشروع</Button>
                    ) : null,
                },
              ]}
            />
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <AuthGuard><Approvals /></AuthGuard>;
}
