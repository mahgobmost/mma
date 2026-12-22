"use client";
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";

type SettingRow = { key: string; value: { value: number } };

const EDITABLE: Array<{ key: string; label: string; hint: string }> = [
  { key: "qa.pass_threshold", label: "عتبة القبول في التقييم (%)", hint: "أقل من كده المخرج يترفض ويتعاد" },
  { key: "qa.max_rounds", label: "أقصى عدد جولات إعادة", hint: "بعدها المخرج يتعلّم flagged ويظهر للمستخدم" },
  { key: "decision.min_confidence", label: "أقل ثقة مسموحة قبل التوليد (%)", hint: "أقل من كده المحرك يوقف ويسأل" },
  { key: "brand_brain.completeness_target", label: "هدف اكتمال البراند برين (%)", hint: "الحد اللي تحته التشغيل الكامل يتوقف" },
];

function Settings() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [workspaceName, setWorkspaceName] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const { data: ws, error: wsErr } = await sb.from("workspaces").select("id,name").limit(1).maybeSingle();
    if (wsErr || !ws) { setError(wsErr?.message ?? "مفيش مساحة عمل مرتبطة بحسابك."); setLoading(false); return; }
    setWorkspaceId(ws.id);
    setWorkspaceName(ws.name);
    const { data: rows, error: setErr } = await sb.from("settings").select("key,value").eq("workspace_id", ws.id);
    if (setErr) setError(setErr.message);
    const map: Record<string, string> = {};
    for (const r of (rows ?? []) as SettingRow[]) {
      if (r.value && typeof r.value.value === "number") map[r.key] = String(r.value.value);
    }
    setValues(map);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!workspaceId) return;
    setError(null); setNotice(null);
    const { error: nameErr } = await supabase().from("workspaces").update({ name: workspaceName.trim() }).eq("id", workspaceId);
    if (nameErr) { setError(nameErr.message); return; }
    for (const item of EDITABLE) {
      const raw = values[item.key];
      if (raw === undefined || raw === "") continue;
      const num = Number(raw);
      if (Number.isNaN(num)) { setError(`قيمة غير رقمية في «${item.label}».`); return; }
      const { error } = await supabase()
        .from("settings")
        .upsert({ workspace_id: workspaceId, key: item.key, value: { value: num } }, { onConflict: "workspace_id,key" });
      if (error) { setError(error.message); return; }
    }
    setNotice("اتحفظت الإعدادات.");
    load();
  }

  return (
    <Shell title="الإعدادات">
      {error && <p className="mb-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30">{error}</p>}
      {notice && <p className="mb-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">{notice}</p>}
      {loading ? <p className="text-sm text-muted">بيتحمّل…</p> : (
        <div className="flex max-w-2xl flex-col gap-4">
          <section className="card border-line bg-white p-4 dark:bg-surface">
            <h2 className="mb-3 font-semibold">مساحة العمل</h2>
            <label className="text-sm">الاسم
              <input className="field-input mt-1" value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} />
            </label>
          </section>

          <section className="card border-line bg-white p-4 dark:bg-surface">
            <h2 className="mb-1 font-semibold">حدود الجودة والقرار</h2>
            <p className="mb-3 text-xs text-muted">القيم دي بتتقرأ من القاعدة وبتتحكم في التشغيل، مش مكتوبة في الكود.</p>
            <div className="flex flex-col gap-3">
              {EDITABLE.map((item) => (
                <label key={item.key} className="text-sm">
                  {item.label}
                  <input className="field-input mt-1" inputMode="numeric" dir="ltr" value={values[item.key] ?? ""}
                    onChange={(e) => setValues({ ...values, [item.key]: e.target.value })} />
                  <span className="mt-1 block text-xs text-muted">{item.hint}</span>
                </label>
              ))}
            </div>
          </section>

          <button onClick={save} className="self-start rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-ink">حفظ الإعدادات</button>
        </div>
      )}
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Settings /></AuthGuard>;
}
