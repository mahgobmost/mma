"use client";
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";

type AuditRow = {
  id: number;
  action: string;
  entity: string;
  entity_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  at: string;
};

const ACTION_LABEL: Record<string, string> = {
  brand_brain_write: "كتابة في البراند برين",
  tag_promotion_request: "طلب ترقية وسم",
  approval_decided: "قرار موافقة",
  run_status_change: "تغيير حالة تشغيل",
  stage_status_change: "تغيير حالة مرحلة",
  backfill_missing_unit_cost: "تعبئة تكلفة ناقصة",
};

function diffKeys(before: Record<string, unknown> | null, after: Record<string, unknown> | null): string[] {
  if (!before || !after) return [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
}

function Audit() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase()
      .from("audit_log")
      .select("id,action,entity,entity_id,before,after,at")
      .order("at", { ascending: false })
      .limit(100);
    if (error) setError(error.message);
    setRows((data ?? []) as AuditRow[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <Shell title="سجل التدقيق">
      {error && <p className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{error}</p>}

      <p className="mb-4 text-xs text-muted">
        السجل ده للإضافة بس — مفيش تعديل ولا حذف عليه (trigger في القاعدة بيرفض الاتنين). كل سطر بيوري مين عمل إيه، والقيم قبل وبعد.
      </p>

      {loading ? (
        <p className="text-sm text-muted">بيتحمّل…</p>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white/60 px-6 py-10 text-center dark:bg-surface/40">
          <p className="text-sm font-semibold">السجل فاضي</p>
          <p className="mt-1 text-xs text-muted">أول ما يحصل تعديل في البراند برين أو قرار موافقة أو تغيير حالة تشغيل، هيظهر هنا بسطر وبالقيم قبل وبعد.</p>
        </div>
      ) : (
        <ul className="card divide-y divide-line">
          {rows.map((r) => {
            const changed = diffKeys(r.before, r.after);
            const open = openId === r.id;
            return (
              <li key={r.id} className="px-4 py-3 text-sm">
                <button onClick={() => setOpenId(open ? null : r.id)} className="flex w-full flex-wrap items-center gap-2 text-start">
                  <span className="font-medium">{ACTION_LABEL[r.action] ?? r.action}</span>
                  <span className="chip text-[11px] text-muted">{r.entity}</span>
                  {r.entity_id && <span className="text-[11px] text-muted">{r.entity_id}</span>}
                  <span className="ms-auto text-xs text-muted">{new Date(r.at).toLocaleString("ar-EG")}</span>
                </button>
                {changed.length > 0 && !open && (
                  <p className="mt-1 text-[11px] text-muted">اتغير: {changed.join(" · ")}</p>
                )}
                {open && (
                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    <div className="rounded-lg border border-line p-2">
                      <div className="mb-1 text-[11px] font-semibold text-muted">قبل</div>
                      <pre className="overflow-x-auto text-[11px] leading-relaxed" dir="ltr">{JSON.stringify(r.before, null, 2)}</pre>
                    </div>
                    <div className="rounded-lg border border-line p-2">
                      <div className="mb-1 text-[11px] font-semibold text-muted">بعد</div>
                      <pre className="overflow-x-auto text-[11px] leading-relaxed" dir="ltr">{JSON.stringify(r.after, null, 2)}</pre>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Audit /></AuthGuard>;
}
