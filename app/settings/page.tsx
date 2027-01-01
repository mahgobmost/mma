"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTeamRole } from "@/lib/auth/role";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { GOVERNORATES } from "@/lib/orders/governorates";
import { rateValue, type ShippingRow } from "@/lib/orders/shipping";
import { chosenWorkspace, listWorkspaces, pickActive } from "@/lib/workspaces/active";
import { TeamInvites } from "@/components/team-invites";
import { StoreSettings, type StoreSettingsHandle } from "@/components/store/store-settings";
import { TelegramChannel } from "@/components/telegram-channel";
import { Badge, Banner, Button, Card, Input, PageHeader } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { planSettings, stageFailure } from "@/lib/settings/save-plan";

type SettingRow = { key: string; value: { value: number } };

const EDITABLE: Array<{ key: string; label: string; hint: string; emptyMeans?: number }> = [
  { key: "qa.pass_threshold", label: "عتبة القبول في التقييم (%)", hint: "أقل من كده المخرج يترفض ويتعاد" },
  { key: "qa.max_rounds", label: "أقصى عدد جولات إعادة", hint: "بعدها المخرج يتعلّم flagged ويظهر للمستخدم" },
  { key: "decision.min_confidence", label: "أقل ثقة مسموحة قبل التوليد (%)", hint: "أقل من كده المحرك يوقف ويسأل" },
  { key: "brand_brain.completeness_target", label: "هدف اكتمال البراند برين (%)", hint: "الحد اللي تحته التشغيل الكامل يتوقف" },
  // الحقل الفاضي **مايتخزنش صفر**: «مقفول» قرار، و«مفيش رقم» حاجة تانية — والصفر المكتوب بيدّعي إن
  // حد اختار. الفاضي بيتسيب زي ما هو، والغياب نفسه معناه مقفول.
  { key: "qa.independent_judge", label: "محكّم مستقل لكل مرحلة", hint: "بيدّي رقم جودة حقيقي لكل مرحلة، وبيكلّف نداء موديل زيادة لكل مرحلة. سيبه فاضي = مقفول" },
];

function Settings() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [workspaceName, setWorkspaceName] = useState("");
  // A save in flight: the button shows it and nothing else can press it twice.
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  // One price per governorate, as typed. Empty means zero, which the storefront prints as free.
  const [ship, setShip] = useState<Record<string, string>>({});
  // «مجاني» is its own answer, not a zero in the box: a stored zero that was never ticked here is a
  // governorate the shop does not deliver to, and it loads as an empty box.
  const [free, setFree] = useState<Record<string, boolean>>({});
  // The store's settings are the manager's: an «أوبريدر» moves orders, and the database refuses her write
  // anyway. Showing her the save button only teaches her to press something that fails.
  // The settings row is guarded by `is_workspace_editor()` in the database — owner and editor both
  // save it. `canManage` is owner-only and belongs to the team screen.
  // The settings and the shipping rates are owner-only in the database (`is_workspace_owner`), so the
  // button is the owner's too. `canEdit` let an editor press «حفظ» and take a 403 — the same defect as a
  // viewer's «عدّلي» in the inventory.
  // The role arrives with its own sentence for every state that is not «ready»: checking, no session, no
  // shop, a failed read, no membership. One flat «الدور بتاعك مش بيسمح» told the owner she was not the
  // owner while the role was still being read.
  const { canManage, loading: roleLoading, message: roleMessage } = useTeamRole(workspaceId);
  const roleWhy = roleMessage ?? "الدور بتاعك مش بيسمح بتعديل الإعدادات";
  const [error, setError] = useState<string | null>(null);
  // The store fields save with this screen's own button — one button, one save, one truth.
  const storeRef = useRef<StoreSettingsHandle | null>(null);
  // Whether the message describes a save that partly landed. The banner title has to match the sentence:
  // «الحفظ ماحصلش» over a write that did land sends the merchant to save again for nothing.
  const [errorPartial, setErrorPartial] = useState(false);
  // الحقول اللي التحقق رفضها. الرسالة بتقول «فيه حاجة غلط»، والحقل نفسه لازم يقول إنه هو.
  const [badKeys, setBadKeys] = useState<string[]>([]);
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

  /**
   * The save, wrapped: every path ends in a sentence and a free button.
   *
   * With the network cut, this button used to leave the screen exactly as it was — the values typed, the
   * row unchanged — so the merchant read «saved» from a screen that never said anything. A thrown fetch
   * now lands here, says so, and the button comes back.
   */
  async function save() {
    setSaving(true);
    try {
      await saveInner();
    } catch (caught) {
      setError(humanError(caught, "جرّب تاني."));
    } finally {
      setSaving(false);
    }
  }

  async function saveInner() {
    if (!workspaceId) return;
    setError(null);
    setErrorPartial(false);
    setNotice(null);

    // Everything is checked before anything is written. A save that writes the name and then stops at an
    // empty field is a save that says «failed» over a row that moved.
    const name = workspaceName.trim();
    if (!name) {
      setError("اسم مساحة العمل فاضي — اكتبيه الأول، وبعدها احفظي.");
      return;
    }
    const plan = planSettings(EDITABLE.map((item) => ({ key: item.key, label: item.label, raw: values[item.key] ?? "", emptyMeans: item.emptyMeans })));
    if (!plan.ok) {
      setError(plan.problems.join(" · "));
      setBadKeys(plan.badKeys);
      // الفوكس على أول حقل غلط: الرسالة فوق الشاشة، والحقل ممكن يكون تحت — والمستخدم بيدوّر بنفسه.
      requestAnimationFrame(() => {
        const first = document.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
        first?.focus();
        first?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
      return;
    }
    setBadKeys([]);

    setSaving(true);
    // What has already landed. Every refusal below names it, so «فشل» is only said when nothing moved.
    const saved: string[] = [];
    const stop = (failed: string, reason: string) => {
      setError(stageFailure(saved, failed, reason));
      setErrorPartial(saved.length > 0);
    };
    try {
      // A name is written, not assumed: the row comes back or the save failed. `if (!error)` was the bug —
      // row-level security refuses a write by matching no row and answering no error, so the screen said
      // «اتحفظت» over an empty write.
      const nameWrite = await supabase().from("workspaces").update({ name }).eq("id", workspaceId).select("id");
      if (nameWrite.error) return stop("اسم مساحة العمل", humanError(nameWrite.error));
      if (!((nameWrite.data ?? []) as unknown[]).length) {
        return stop("اسم مساحة العمل", "مفيش صف رجع من القاعدة — إما مفيش صلاحية تعديل، أو المساحة مش موجودة.");
      }
      saved.push("اسم مساحة العمل");

      // The pixel and currency fields are part of this screen, so this button saves them. They used to
      // have their own button further down: the merchant pressed the one at the top, the screen said
      // «اتحفظت الإعدادات», and no pixel was ever written.
      const storeNote = await storeRef.current?.save();
      if (storeNote) return stop("بيكسل الإعلانات وعملة المتجر", storeNote);
      if (storeRef.current?.ready) saved.push("بيكسل الإعلانات وعملة المتجر");

      for (const item of plan.planned) {
        const write = await supabase()
          .from("settings")
          .upsert({ workspace_id: workspaceId, key: item.key, value: { value: item.value }, updated_at: new Date().toISOString() }, { onConflict: "workspace_id,key" })
          .select("key");
        if (write.error) return stop(`«${item.label}»`, humanWriteError(write.error));
        if (!((write.data ?? []) as unknown[]).length) {
          return stop(`«${item.label}»`, "مفيش صف رجع من القاعدة. إما مفيش صلاحية تعديل على المساحة دي، أو القيمة مرفوضة.");
        }
        saved.push(`«${item.label}»`);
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
        const shipWrite = await supabase().from("shipping_rates").upsert(rows, { onConflict: "workspace_id,governorate" }).select("governorate");
        if (shipWrite.error) return stop("أسعار الشحن", humanWriteError(shipWrite.error));
        if (!((shipWrite.data ?? []) as unknown[]).length) {
          return stop("أسعار الشحن", "مفيش صف رجع من القاعدة — جرّبي تحديث الصفحة.");
        }
        saved.push("أسعار الشحن");
      }
      if (cleared.length) {
        const clearWrite = await supabase().from("shipping_rates").delete().eq("workspace_id", workspaceId).in("governorate", cleared).select("governorate");
        if (clearWrite.error) return stop("مسح المحافظات الفاضية", humanWriteError(clearWrite.error));
      }

      // The sentence is said here, after every write came back with a row — not before the first one.
      const kept = plan.skipped.length ? ` و«${plan.skipped.join("» و«")}» سِيبناها زي ما هي (فاضية).` : "";
      setNotice(`اتحفظت الإعدادات.${kept}`);
      await load();
    } finally {
      // Whatever happened, the button comes back: a form that stays frozen after a refusal teaches the
      // merchant to reload instead of reading the message.
      setSaving(false);
    }
  }

  return (
    <Shell title="الإعدادات">
      <PageHeader
        eyebrow="الحساب"
        title="الإعدادات"
        description="اسم مساحة العمل، الدومين، البكسل، وحدود الجودة والقرار — كلها بتتقرا من القاعدة وبتتحكم في التشغيل. أسعار الشحن ليها شاشتها."
        actions={
          <>
            <Button onClick={() => void save()} loading={saving} disabled={loading || roleLoading || !workspaceId || !canManage} title={canManage ? undefined : roleWhy}>
              حفظ الإعدادات
            </Button>
            {/* السبب مكتوب على الشاشة، مش مخبّي في `title`: عضو مشاهد بيفتح الشاشة ويلاقي الزرار
                مقفول، ولازم يعرف من غير ما يحوّم بالماوس. */}
            {roleLoading || canManage ? null : (
              <span role="status" style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-muted)", alignSelf: "center" }}>
                {roleWhy}
              </span>
            )}
          </>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "var(--space-4)", minWidth: 0 }}>
        {/* `role="alert"` مش `status`: سبب الرفض لازم يتقري فورًا ويبقى موجود طول ما الحقل غلط. */}
        {error ? (
          <div role="alert">
            <Banner tone="error" sticky title={errorPartial ? "الحفظ حصل جزئيًا" : "الحفظ ماحصلش"}>{error}</Banner>
          </div>
        ) : null}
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
                    // الحقل الغلط بيتعلّم (`aria-invalid`) وبيربط رسالته، مش نص أحمر في بانر بس.
                    invalid={badKeys.includes(item.key)}
                    error={badKeys.includes(item.key) ? error : undefined}
                  />
                ))}
              </div>
            </Card>

            {/* The shipping prices have their own screen, with the governorate list, the free-delivery
                switch and the validation. A second copy here meant two places to change one price. */}
            <Card title="الشحن" description="أسعار التوصيل لكل محافظة على شاشتها — فيها الشحن المجاني والتحقق من الأرقام.">
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <Button kind="secondary" onClick={() => window.location.assign("/shipping")}>افتحي أسعار الشحن</Button>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>المتجر بيقرا الأسعار دي على طول بعد الحفظ.</span>
              </div>
            </Card>

            {workspaceId ? <StoreSettings ref={storeRef} workspaceId={workspaceId} /> : null}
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
