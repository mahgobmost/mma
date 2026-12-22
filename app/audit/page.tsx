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
      {error && <p className="mb-6 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}

      <p className="mb-6 text-sm text-muted">
        السجل ده للإضافة بس — مفيش تعديل ولا حذف عليه (trigger في القاعدة بيرفض الاتنين). كل سطر بيوري مين عمل إيه، والقيم قبل وبعد.
      </p>

      {loading ? (
        <p className="text-sm text-muted">بيتحمّل…</p>
      ) : rows.length === 0 ? (
        <div className="empty">
          <p className="empty-title">السجل فاضي</p>
          <p className="empty-hint">أول تعديل في البراند برين أو قرار موافقة أو تغيير حالة تشغيل هيظهر هنا بقيمه قبل وبعد.</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="table">
            <thead>
              <tr>
                <th>الإجراء</th>
                <th>الكيان</th>
                <th>المعرّف</th>
                <th className="num">الوقت</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const changed = diffKeys(r.before, r.after);
                const open = openId === r.id;
                return (
                  <>
                    <tr key={r.id} onClick={() => setOpenId(open ? null : r.id)} className="cursor-pointer">
                      <td className="font-medium">{ACTION_LABEL[r.action] ?? r.action}</td>
                      <td className="text-muted">{r.entity}</td>
                      <td className="text-muted">{r.entity_id ?? "—"}</td>
                      <td className="num text-muted">{new Date(r.at).toLocaleString("ar-EG")}</td>
                    </tr>
                    {changed.length > 0 && !open && (
                      <tr key={`${r.id}-sum`} onClick={() => setOpenId(r.id)} className="cursor-pointer">
                        <td colSpan={4} className="!py-2 text-xs text-muted">اتغير: {changed.join(" · ")}</td>
                      </tr>
                    )}
                    {open && (
                      <tr key={`${r.id}-open`}>
                        <td colSpan={4} className="!py-3">
                          <div className="grid gap-3 md:grid-cols-2">
                            <div className="rounded-md border p-3" style={{ borderColor: "var(--border)" }}>
                              <div className="mb-1 text-xs text-muted">قبل</div>
                              <pre className="overflow-x-auto text-xs leading-relaxed" dir="ltr">{JSON.stringify(r.before, null, 2)}</pre>
                            </div>
                            <div className="rounded-md border p-3" style={{ borderColor: "var(--border)" }}>
                              <div className="mb-1 text-xs text-muted">بعد</div>
                              <pre className="overflow-x-auto text-xs leading-relaxed" dir="ltr">{JSON.stringify(r.after, null, 2)}</pre>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Audit /></AuthGuard>;
}
