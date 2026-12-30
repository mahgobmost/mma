"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";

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

function Approvals() {
  const [rows, setRows] = useState<Approval[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase()
      .from("approvals")
      .select("id,type,status,payload,created_at,decided_at,project_id,projects(product_name)")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) setError(error.message);
    setRows((data ?? []) as unknown as Approval[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function decide(id: string, status: "approved" | "rejected") {
    setError(null); setNotice(null);
    const row = rows.find((r) => r.id === id);
    const { error } = await supabase()
      .from("approvals")
      .update({ status, decided_at: new Date().toISOString() })
      .eq("id", id);
    if (error) { setError(error.message); return; }
    // A run paused at the gate stays paused until somebody decides, so the decision is
    // what moves it: approved lets the chain go on, rejected sends the gated stage back
    // for a retry. Either way the run is never left stopped with no way forward.
    const runId = typeof row?.payload?.run_id === "string" ? row.payload.run_id : null;
    if (runId) {
      const resumed = await supabase().from("runs").update({ status: "running", finished_at: null }).eq("id", runId);
      if (resumed.error) { setError(resumed.error.message); return; }
      const stageNo = typeof row?.payload?.stage_no === "number" ? row.payload.stage_no : null;
      if (status === "rejected" && stageNo !== null) {
        const back = await supabase().from("run_stages").update({ status: "rejected" }).eq("run_id", runId).eq("stage_no", stageNo);
        if (back.error) { setError(back.error.message); return; }
      }
    }
    setNotice(status === "approved" ? "اتعمد الطلب، والتشغيل كمّل من المرحلة اللي بعدها." : "اترفض الطلب، والمرحلة رجعت لإعادة التشغيل.");
    load();
  }

  const pending = rows.filter((r) => r.status === "pending");
  const decided = rows.filter((r) => r.status !== "pending");

  return (
    <Shell title="بوابة الموافقة">
      {error && <p className="mb-6 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {notice && <p className="mb-6 border px-3 py-2 text-sm" style={{ borderColor: "var(--success-line)", background: "var(--success-soft)", color: "var(--success)" }}>{notice}</p>}

      <section className="mb-10">
        <div className="mb-4 flex items-center justify-between">
          <h2>مستني موافقتك</h2>
          <span className="stat-value !text-xl">{pending.length}</span>
        </div>
        {loading ? <p className="text-sm text-muted">بيتحمّل…</p> : pending.length === 0 ? (
          <div className="empty">
            <p className="empty-title">مفيش حاجة مستنية موافقة</p>
            <p className="empty-hint">أي ترقية وسم أو نشر أو صرف هيظهر هنا قبل ما يتنفذ.</p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="table-scroll"><table className="table">
              <thead>
                <tr>
                  <th>النوع</th>
                  <th>المشروع</th>
                  <th>الحقل</th>
                  <th className="num">اتطلب</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pending.map((a) => (
                  <tr key={a.id}>
                    <td className="font-medium">{TYPE_LABELS[a.type] ?? a.type}</td>
                    <td className="text-muted">{a.projects?.product_name ?? "مشروع"}</td>
                    <td className="text-muted">{a.payload?.field ?? "—"}</td>
                    <td className="num text-muted">{new Date(a.created_at).toLocaleDateString("ar-EG")}</td>
                    <td>
                      <div className="flex justify-end gap-2">
                        <button onClick={() => decide(a.id, "approved")} className="btn btn-primary">اعتماد</button>
                        <button onClick={() => decide(a.id, "rejected")} className="btn">رفض</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        )}
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2>اللي اتقرر</h2>
          <span className="stat-value !text-xl">{decided.length}</span>
        </div>
        {decided.length === 0 ? (
          <div className="empty">
            <p className="empty-title">مفيش قرارات بعد</p>
            <p className="empty-hint">كل قرار بيتاخد بيتسجل هنا بالتاريخ والحالة.</p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <table className="table">
              <thead>
                <tr>
                  <th>النوع</th>
                  <th>المشروع</th>
                  <th>الحقل</th>
                  <th>القرار</th>
                  <th className="num">اتقرر</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {decided.map((a) => (
                  <tr key={a.id}>
                    <td className="font-medium">{TYPE_LABELS[a.type] ?? a.type}</td>
                    <td className="text-muted">{a.projects?.product_name ?? "مشروع"}</td>
                    <td className="text-muted">{a.payload?.field ?? "—"}</td>
                    <td>
                      <span className="status" data-tone={a.status === "approved" ? "ok" : "bad"}>
                        {STATUS_LABELS[a.status] ?? a.status}
                      </span>
                    </td>
                    <td className="num text-muted">{new Date(a.decided_at ?? a.created_at).toLocaleDateString("ar-EG")}</td>
                    <td>
                      {a.project_id && (
                        <Link href={`/project/?id=${a.project_id}`} className="text-xs font-medium underline underline-offset-4" style={{ color: "var(--primary)" }}>
                          افتح المشروع
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Approvals /></AuthGuard>;
}
