"use client";
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { GOVERNORATES } from "@/lib/orders/governorates";
import { rateValue, type ShippingRow } from "@/lib/orders/shipping";
import { chosenWorkspace, listWorkspaces, pickActive } from "@/lib/workspaces/active";
import { TeamInvites } from "@/components/team-invites";
import { TelegramChannel } from "@/components/telegram-channel";

type SettingRow = { key: string; value: { value: number } };

const EDITABLE: Array<{ key: string; label: string; hint: string }> = [
  { key: "qa.pass_threshold", label: "عتبة القبول في التقييم (%)", hint: "أقل من كده المخرج يترفض ويتعاد" },
  { key: "qa.max_rounds", label: "أقصى عدد جولات إعادة", hint: "بعدها المخرج يتعلّم flagged ويظهر للمستخدم" },
  { key: "decision.min_confidence", label: "أقل ثقة مسموحة قبل التوليد (%)", hint: "أقل من كده المحرك يوقف ويسأل" },
  { key: "brand_brain.completeness_target", label: "هدف اكتمال البراند برين (%)", hint: "الحد اللي تحته التشغيل الكامل يتوقف" },
  { key: "qa.independent_judge", label: "محكّم مستقل لكل مرحلة (0 = مقفول)", hint: "بيدّي رقم جودة حقيقي لكل مرحلة، وبيكلّف نداء موديل زيادة لكل مرحلة" },
];

function Settings() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [workspaceName, setWorkspaceName] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  // One price per governorate, as typed. Empty means zero, which the storefront prints as free.
  const [ship, setShip] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const { rows: workspaces, error: wsErr } = await listWorkspaces(sb as unknown as Parameters<typeof listWorkspaces>[0]);
    const activeId = pickActive(workspaces, chosenWorkspace());
    if (wsErr || !activeId) { setError(wsErr ?? "مفيش مساحة عمل مرتبطة بحسابك."); setLoading(false); return; }
    setWorkspaceId(activeId);
    setWorkspaceName(workspaces.find((row) => row.id === activeId)?.name ?? "");
    const { data: rows, error: setErr } = await sb.from("settings").select("key,value").eq("workspace_id", activeId);
    if (setErr) setError(setErr.message);
    const map: Record<string, string> = {};
    for (const r of (rows ?? []) as SettingRow[]) {
      if (r.value && typeof r.value.value === "number") map[r.key] = String(r.value.value);
    }
    setValues(map);

    const { data: rates, error: rateErr } = await sb.from("shipping_rates").select("governorate,price").eq("workspace_id", activeId);
    if (rateErr) setError(rateErr.message);
    const shipMap: Record<string, string> = {};
    for (const row of (rates ?? []) as ShippingRow[]) {
      if (row?.governorate) shipMap[row.governorate] = String(rateValue(row.price));
    }
    setShip(shipMap);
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
    const rows = GOVERNORATES.map((governorate) => ({
      workspace_id: workspaceId,
      governorate,
      price: rateValue(ship[governorate] === "" || ship[governorate] === undefined ? 0 : ship[governorate]),
      updated_at: new Date().toISOString(),
    }));
    const { error: shipErr } = await supabase().from("shipping_rates").upsert(rows, { onConflict: "workspace_id,governorate" });
    if (shipErr) { setError(shipErr.message); return; }

    setNotice("اتحفظت الإعدادات.");
    load();
  }

  return (
    <Shell title="الإعدادات">
      {error && <p className="mb-6 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {notice && <p className="mb-6 border px-3 py-2 text-sm" style={{ borderColor: "var(--success-line)", background: "var(--success-soft)", color: "var(--success)" }}>{notice}</p>}
      {loading ? <p className="text-sm text-muted">بيتحمّل…</p> : (
        <div className="flex max-w-2xl flex-col gap-6">
          <section className="panel">
            <h2 className="mb-4">مساحة العمل</h2>
            <label className="field-label">الاسم
              <input className="field-input mt-1.5" value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} />
            </label>
          </section>

          <section className="panel">
            <h2 className="mb-1">حدود الجودة والقرار</h2>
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

          <section className="panel">
            <h2 className="mb-1">الشحن لكل محافظة</h2>
            <p className="mb-3 text-xs text-muted">
              السعر اللي بيتحسب على الأوردر حسب محافظة العميل. صفر معناها شحن مجاني، وتظهر كده في اللاندنج.
              الأوردر بيحسب: سعر الباقة × الكمية + شحن المحافظة.
            </p>
            <p className="mb-3 text-xs" style={{ borderInlineStart: "3px solid var(--border, #cfd6e4)", paddingInlineStart: 8 }}>
              الأسعار دي بتتحمل في الصفحة وقت النشر. عدّلي الشحن → أعيدي نشر الصفحة عشان تظهر للعميل.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
              {GOVERNORATES.map((governorate) => (
                <label key={governorate} className="text-sm">
                  {governorate}
                  <input
                    className="field-input mt-1"
                    inputMode="decimal"
                    dir="ltr"
                    value={ship[governorate] ?? "0"}
                    onChange={(e) => setShip({ ...ship, [governorate]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          </section>

          {workspaceId && <TelegramChannel workspaceId={workspaceId} />}

          <button onClick={save} className="btn btn-primary self-start">حفظ الإعدادات</button>

          {workspaceId && <TeamInvites workspaceId={workspaceId} />}
        </div>
      )}
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Settings /></AuthGuard>;
}
