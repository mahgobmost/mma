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
  payload: { field?: string; note?: string } | null;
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
    const { error } = await supabase()
      .from("approvals")
      .update({ status, decided_at: new Date().toISOString() })
      .eq("id", id);
    if (error) { setError(error.message); return; }
    setNotice(status === "approved" ? "اتعتمد الطلب." : "اترفض الطلب.");
    load();
  }

  const pending = rows.filter((r) => r.status === "pending");
  const decided = rows.filter((r) => r.status !== "pending");

  return (
    <Shell title="بوابة الموافقة">
      {error && <p className="mb-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
      {notice && <p className="mb-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">{notice}</p>}

      <section className="mb-8">
        <div className="mb-3 flex items-center gap-2">
          <h2>مستني موافقتك</h2>
          <span className="chip border-amber-300 bg-amber-50 text-[11px] text-amber-700 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">{pending.length}</span>
        </div>
        {loading ? <p className="text-sm text-muted">بيتحمّل…</p> : pending.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-white/60 px-6 py-8 text-center dark:bg-surface/40">
            <p className="text-sm font-semibold">مفيش حاجة مستنية موافقة</p>
            <p className="mt-1 text-xs text-muted">أي ترقية وسم أو نشر أو صرف هيظهر هنا قبل ما يتنفذ.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {pending.map((a) => (
              <li key={a.id} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{TYPE_LABELS[a.type] ?? a.type}</span>
                      <span className="chip border-amber-300 text-[11px] text-amber-700 dark:border-amber-900 dark:text-amber-300">{STATUS_LABELS[a.status] ?? a.status}</span>
                    </div>
                    <div className="mt-1 text-xs text-muted">
                      {a.projects?.product_name ?? "مشروع"}{a.payload?.field ? ` · الحقل: ${a.payload.field}` : ""}
                      {a.payload?.note ? ` · ${a.payload.note}` : ""}
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted">{new Date(a.created_at).toLocaleString("ar-EG")}</div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => decide(a.id, "approved")} className="btn btn-primary">اعتماد</button>
                    <button onClick={() => decide(a.id, "rejected")} className="btn btn-ghost">رفض</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center gap-2">
          <h2>اللي اتقرر</h2>
          <span className="chip text-[11px] text-muted">{decided.length}</span>
        </div>
        {decided.length === 0 ? (
          <p className="text-sm text-muted">مفيش قرارات لسه.</p>
        ) : (
          <ul className="card divide-y divide-line">
            {decided.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                <span className="font-medium">{TYPE_LABELS[a.type] ?? a.type}</span>
                <span className="text-xs text-muted">{a.projects?.product_name ?? "مشروع"}</span>
                {a.payload?.field && <span className="text-xs text-muted">· {a.payload.field}</span>}
                <span className={`chip text-[11px] ${a.status === "approved" ? "border-accent/40 text-accent" : "border-red-300 text-red-600 dark:border-red-900 dark:text-red-400"}`}>
                  {STATUS_LABELS[a.status] ?? a.status}
                </span>
                <span className="text-xs text-muted">{new Date(a.decided_at ?? a.created_at).toLocaleString("ar-EG")}</span>
                {a.project_id && <Link href={`/project/?id=${a.project_id}`} className="ms-auto text-xs font-semibold text-accent hover:underline">افتح المشروع</Link>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Approvals /></AuthGuard>;
}
