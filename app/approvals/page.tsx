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
      {error && <p className="mb-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30">{error}</p>}
      {notice && <p className="mb-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">{notice}</p>}

      <section className="mb-6">
        <h2 className="mb-2 font-semibold">مستني موافقتك ({pending.length})</h2>
        {loading ? <p className="text-sm text-muted">بيتحمّل…</p> : pending.length === 0 ? (
          <p className="text-sm text-muted">مفيش حاجة مستنية موافقة.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {pending.map((a) => (
              <li key={a.id} className="card border-line bg-white p-3 dark:bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold">{TYPE_LABELS[a.type] ?? a.type}</div>
                    <div className="text-xs text-muted">
                      {a.projects?.product_name ?? "مشروع"}{a.payload?.field ? ` · الحقل: ${a.payload.field}` : ""}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => decide(a.id, "approved")} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-ink">اعتماد</button>
                    <button onClick={() => decide(a.id, "rejected")} className="rounded-lg border border-line px-3 py-1.5 text-xs">رفض</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">اللي اتقرر ({decided.length})</h2>
        {decided.length === 0 ? <p className="text-sm text-muted">مفيش قرارات لسه.</p> : (
          <ul className="flex flex-col gap-1 text-sm">
            {decided.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line p-2">
                <span>{TYPE_LABELS[a.type] ?? a.type}</span>
                <span className="text-muted">· {a.projects?.product_name ?? "مشروع"}</span>
                {a.payload?.field && <span className="text-muted">· {a.payload.field}</span>}
                <span className={a.status === "approved" ? "text-accent" : "text-red-500"}>· {STATUS_LABELS[a.status] ?? a.status}</span>
                <span className="text-muted">· {new Date(a.decided_at ?? a.created_at).toLocaleString("ar-EG")}</span>
                {a.project_id && <Link href={`/project/?id=${a.project_id}`} className="text-accent underline">افتح المشروع</Link>}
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
