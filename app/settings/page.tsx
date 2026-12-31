"use client";
import { useCallback, useEffect, useState } from "react";
import { useTeamRole } from "@/lib/auth/role";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { GOVERNORATES } from "@/lib/orders/governorates";
import { rateValue, type ShippingRow } from "@/lib/orders/shipping";
import { chosenWorkspace, listWorkspaces, pickActive } from "@/lib/workspaces/active";
import { TeamInvites } from "@/components/team-invites";
import { TelegramChannel } from "@/components/telegram-channel";
import { Badge, Banner, Button, Card, Input, PageHeader } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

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
  // «مجاني» is its own answer, not a zero in the box: a stored zero that was never ticked here is a
  // governorate the shop does not deliver to, and it loads as an empty box.
  const [free, setFree] = useState<Record<string, boolean>>({});
  // The store's settings are the manager's: an «أوبريدر» moves orders, and the database refuses her write
  // anyway. Showing her the save button only teaches her to press something that fails.
  const { canManage } = useTeamRole(workspaceId);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    // A read that throws used to leave «بيتحمّل…» on the screen for ever: nothing set `loading` back.
    try {
    const sb = supabase();
    const { rows: workspaces, error: wsErr } = await listWorkspaces(sb as unknown as Parameters<typeof listWorkspaces>[0]);
    const activeId = pickActive(workspaces, chosenWorkspace());
    if (wsErr || !activeId) { setError(wsErr ?? "مفيش مساحة عمل مرتبطة بحسابك."); setLoading(false); return; }
    setWorkspaceId(activeId);
    setWorkspaceName(workspaces.find((row) => row.id === activeId)?.name ?? "");
    const { data: rows, error: setErr } = await sb.from("settings").select("key,value").eq("workspace_id", activeId);
    if (setErr) setError(humanWriteError(setErr));
    const map: Record<string, string> = {};
    for (const r of (rows ?? []) as SettingRow[]) {
      if (r.value && typeof r.value.value === "number") map[r.key] = String(r.value.value);
    }
    setValues(map);

    const { data: rates, error: rateErr } = await sb.from("shipping_rates").select("governorate,price,is_free").eq("workspace_id", activeId);
    if (rateErr) setError(humanError(rateErr));
    const shipMap: Record<string, string> = {};
    const freeMap: Record<string, boolean> = {};
    for (const row of (rates ?? []) as ShippingRow[]) {
      if (!row?.governorate) continue;
      if (row.is_free === true) {
        freeMap[row.governorate] = true;
        shipMap[row.governorate] = "";
        continue;
      }
      const price = rateValue(row.price);
      // A zero nobody ticked is «we do not deliver there», so the box stays empty.
      shipMap[row.governorate] = price > 0 ? String(price) : "";
    }
    setShip(shipMap);
    setFree(freeMap);
    setLoading(false);
    } catch (caught) {
      setError(humanError(caught, "مقدرناش نقرا الإعدادات — جرّبي تحديث الصفحة."));
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!workspaceId) return;
    setError(null); setNotice(null);
    const { error: nameErr } = await supabase().from("workspaces").update({ name: workspaceName.trim() }).eq("id", workspaceId);
    if (nameErr) { setError(humanError(nameErr)); return; }
    for (const item of EDITABLE) {
      const raw = values[item.key];
      if (raw === undefined || raw === "") continue;
      const num = Number(raw);
      if (Number.isNaN(num)) { setError(`قيمة غير رقمية في «${item.label}».`); return; }
      // A percentage over 100 is not a stricter gate, it is an impossible one: the judge scores out
      // of 100, so 150 rejects every stage of every run and nothing says why. The field takes any
      // text, so the range is checked here, before the value reaches the database.
      if (item.label.includes("%") && (num < 0 || num > 100)) {
        setError(`«${item.label}» لازم تكون بين ٠ و١٠٠ — ${toArabicDigits(String(num))} مش قيمة صالحة.`);
        return;
      }
      if (num < 0) { setError(`«${item.label}» مش ممكن تكون بالسالب.`); return; }
      const { error } = await supabase()
        .from("settings")
        .upsert({ workspace_id: workspaceId, key: item.key, value: { value: num } }, { onConflict: "workspace_id,key" });
      if (error) { setError(humanError(error)); return; }
    }
    // An empty box is «مفيش سعر» for a governorate the shop does not ship to, and a typed zero is free
    // shipping. Storing both as 0 charged free delivery to every place the merchant left blank.
    const cleared = GOVERNORATES.filter((governorate) => !free[governorate] && (ship[governorate] ?? "").trim() === "");
    const rows = GOVERNORATES.filter((governorate) => !cleared.includes(governorate)).map((governorate) => ({
      workspace_id: workspaceId,
      governorate,
      price: free[governorate] ? 0 : rateValue(ship[governorate]),
      is_free: free[governorate] === true,
      updated_at: new Date().toISOString(),
    }));
    if (rows.length) {
      const { error: shipErr } = await supabase().from("shipping_rates").upsert(rows, { onConflict: "workspace_id,governorate" });
      if (shipErr) { setError(humanWriteError(shipErr)); return; }
    }
    if (cleared.length) {
      const { error: clearErr } = await supabase().from("shipping_rates").delete().eq("workspace_id", workspaceId).in("governorate", cleared);
      if (clearErr) { setError(humanWriteError(clearErr)); return; }
    }

    setNotice("اتحفظت الإعدادات.");
    load();
  }

  return (
    <Shell title="الإعدادات">
      <PageHeader
        eyebrow="الحساب"
        title="الإعدادات"
        description="اسم مساحة العمل، الدومين، البكسل، حدود الجودة والقرار، والشحن لكل محافظة — كلها بتتقرا من القاعدة وبتتحكم في التشغيل."
        actions={
          <>
            {loading ? null : <Badge tone="neutral">{toArabicDigits(String(GOVERNORATES.length))} محافظة</Badge>}
            <Button onClick={() => void save()} disabled={loading || !workspaceId || !canManage} title={canManage ? undefined : "الدور بتاعك مش بيسمح بتعديل الإعدادات"}>
              حفظ الإعدادات
            </Button>
          </>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "var(--space-4)", minWidth: 0 }}>
        {error ? <Banner tone="error" title="الحفظ ماحصلش">{error}</Banner> : null}
        {notice ? <Banner tone="success" onClose={() => setNotice(null)}>{notice}</Banner> : null}

        {loading ? (
          <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بيتحمّل…</p>
        ) : (
          <>
            {/* The domain is a store setting, and the settings screen said nothing about it: a merchant
                looking for «أربط دوميني» ended up nowhere. The work itself lives on its own screen because
                it needs the DNS record; this is the door to it. */}
            <Card title="الدومين" description="المتجر بيفتح على لينك mma.mahgobmost.workers.dev/s/<اسم المتجر>. لو عايزة دومينك (shop.example.com)، اربطيه من شاشة الدومينات — وفيها السجل المطلوب من Cloudflare.">
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <Button kind="secondary" onClick={() => window.location.assign("/domains")}>افتحي شاشة الدومينات</Button>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>الربط بيتعمل مرة واحدة، والشهادة بتتظبط لوحدها.</span>
              </div>
            </Card>

            <Card title="مساحة العمل" description="الاسم اللي بيظهر في القايمة الجانبية وفي الفواتير.">
              <Input label="الاسم" value={workspaceName} onChange={setWorkspaceName} />
            </Card>

            <Card title="حدود الجودة والقرار" description="القيم دي بتتقرأ من القاعدة وبتتحكم في التشغيل، مش مكتوبة في الكود.">
              <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
                {EDITABLE.map((item) => (
                  <Input
                    key={item.key}
                    label={item.label}
                    value={values[item.key] ?? ""}
                    onChange={(next) => setValues({ ...values, [item.key]: next })}
                    help={item.hint}
                    inputMode="numeric"
                  />
                ))}
              </div>
            </Card>

            <Card
              title="الشحن لكل محافظة"
              description="السعر اللي بيتحسب على الأوردر حسب محافظة العميل. علّم «مجاني» لو بتشحن للمحافظة دي ببلاش. الأوردر بيحسب: سعر الباقة × الكمية + شحن المحافظة."
            >
              <div style={{ display: "grid", gap: "var(--space-4)" }}>
                <Banner tone="info">
                  الأسعار دي بتوصل للمتجر على طول بعد الحفظ — مفيش خطوة نشر مخفية. سيب الخانة فاضية يعني «مش بنوصّل» للمحافظة دي، وعلّم «مجاني» لو بتشحن لها ببلاش.
                </Banner>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "var(--space-3)" }}>
                  {GOVERNORATES.map((governorate) => (
                    <div key={governorate} style={{ display: "grid", gap: 6, alignContent: "start" }}>
                      <Input
                        label={governorate}
                        value={free[governorate] ? "مجاني" : ship[governorate] ?? ""}
                        placeholder="—"
                        onChange={(next) => {
                          if (free[governorate]) return;
                          setShip({ ...ship, [governorate]: next });
                        }}
                        inputMode="numeric"
                      />
                      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                        <input
                          type="checkbox"
                          checked={free[governorate] === true}
                          onChange={(event) => setFree({ ...free, [governorate]: event.target.checked })}
                        />
                        شحن مجاني
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            {workspaceId ? <TelegramChannel workspaceId={workspaceId} /> : null}

            {workspaceId ? <TeamInvites workspaceId={workspaceId} /> : null}
          </>
        )}
      </div>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Settings /></AuthGuard>;
}
