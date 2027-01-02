"use client";
// Coupons: the codes a merchant hands out, what each one takes off, and how many times it was used.
//
// The screen reads the `coupons` table with the signed-in session, so row-level security decides which
// codes are here — this workspace's, never another store's. A code that stops working is switched off
// rather than deleted: its redemptions point at it, and a merchant reading an old order should still
// find the code that was used on it.
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Shell } from "../../components/shell";
import { Badge, Banner, Button, Card, EmptyState, Field, Modal, PageHeader } from "../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { couponCode } from "@/lib/coupons/code";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { useTeamRole } from "@/lib/auth/role";

type Kind = "percent" | "fixed" | "free_shipping";

type Coupon = {
  id: string;
  code: string;
  kind: Kind;
  value: number;
  min_total: number;
  max_uses: number | null;
  uses_count: number;
  per_customer: number | null;
  ends_at: string | null;
  active: boolean;
  note: string | null;
};

// A field and its label. `minWidth: 0` is the load-bearing part: an input's intrinsic width is about
// twenty characters, and a grid cell that refuses to go narrower than its content pushes the whole
// page wider than the screen — which is exactly what the first screenshot of this screen showed.
const FIELD: CSSProperties = { minWidth: 0, width: "100%", boxSizing: "border-box", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: "10px 12px", fontSize: 14 };
const LABEL: CSSProperties = { display: "grid", gap: 6, fontSize: 13, minWidth: 0 };

const KIND_LABEL: Record<Kind, string> = {
  percent: "نسبة %",
  fixed: "مبلغ ثابت",
  free_shipping: "شحن مجاني",
};

/** What the code does, in one line a merchant can check at a glance. */
function ruleOf(coupon: Coupon, currency = "ج.م"): string {
  if (coupon.kind === "free_shipping") return "الشحن علينا";
  const amount = coupon.kind === "percent" ? `${Math.round(coupon.value)}%` : `${Math.round(coupon.value)} ${currency}`;
  return coupon.min_total > 0 ? `${amount} على أوردر من ${Math.round(coupon.min_total)} ${currency}` : `${amount} على أي أوردر`;
}

export default function CouponsPage() {
  const [rows, setRows] = useState<Coupon[]>([]);
  /** عدد الكوبونات في القاعدة (مش الصفوف اللي وصلت). `null` = مش معروف. */
  const [total, setTotal] = useState<number | null>(null);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  // الكوبونات كتابة: المشاهد بيقرا القايمة ومايشوفش زرار بيعدّل. السيرفر بيرفض أصلًا، بس الزرار
  // اللي بيرجع مرفوض بيقول للتاجر «جرّب» وهو مش من حقه.
  const { canEdit, loading: roleLoading } = useTeamRole(workspaceId);
  const readOnly = !roleLoading && !canEdit;
  // سبب مكتوب جنب الزرار المعطّل — بدل «مش مسموح».
  const noWriteWhy = 'دورك مشاهد — الشاشة دي بتتقرا بس. عشان تكتب، خلّي المالك يرفع دورك لتعديل.';
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [code, setCode] = useState("");
  const [kind, setKind] = useState<Kind>("percent");
  const [value, setValue] = useState("10");
  const [minTotal, setMinTotal] = useState("0");
  const [maxUses, setMaxUses] = useState("");
  const [perCustomer, setPerCustomer] = useState("");
  // When the code stops working. Optional: an empty field is a code with no end, and a date is the last
  // day it is accepted — the shop's own check already refuses a code past its end.
  const [endsAt, setEndsAt] = useState("");
  // A coupon that is wrong has to be fixable. Until now the only actions were «فعّليه/وقّفيه», so a typo
  // in the amount meant switching the code off and living with a wrong row in the list.
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [removing, setRemoving] = useState<Coupon | null>(null);

  async function load() {
    // A read that throws (no session, a network cut) left the screen on «بنقرا…» for ever: the promise
    // rejected, nothing set the state, and the merchant waited on a screen that had already given up.
    try {
      // القايمة كانت بلا فلتر مساحة (الكتابة كانت مقيّدة): عضو في متجرين بيشوف أكواد وخدومات متجر تاني.
      const { id: workspaceId } = await activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0]);
      const read = await supabase()
        .from("coupons")
        .select("id,code,kind,value,min_total,max_uses,uses_count,per_customer,ends_at,active,note", { count: "exact" })
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(100);
      setTotal(typeof read.count === "number" ? read.count : null);
      if (read.error) {
        setError(humanError(read.error));
        setState("error");
        return;
      }
      setRows((read.data ?? []) as Coupon[]);
      setState("ready");
    } catch (caught) {
      setError(humanError(caught));
      setState("error");
    }
  }

  useEffect(() => {
    void (async () => {
      // `memberships` بلا فلتر مستخدم بترجّع أول صف — وممكن يكون صف عضو تاني في مساحة تانية، فالكوبونات
      // بتتقرا وتتكتب في متجر مش بتاع صاحب الحساب. نفس دالة المساحة اللي كل الشاشات بتستخدمها.
      const mine = await activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0]);
      setWorkspaceId(mine.id);
      await load();
    })();
  }, []);

  async function save() {
    // A code is something a customer types on a phone: Latin capitals, digits, a dash and an underscore.
    // `couponCode` is that rule, tested on its own — it trims, upper-cases, and names what it refuses.
    const checked = couponCode(code);
    if (!checked.ok) {
      setNote(checked.message);
      return;
    }
    const clean = checked.code;
    if (!workspaceId) {
      setNote("مفيش مساحة عمل على الحساب ده — الكوبون محتاج متجر.");
      return;
    }
    const amount = kind === "free_shipping" ? 0 : Number(value.replace(/[0-9]/g, (d) => String("0123456789".indexOf(d))));
    // «شحن مجاني» نوعه مالوش قيمة: الحارس ده كان بيرفضه هو نفسه (`amount = 0` وبعدها `amount <= 0`)،
    // فالشاشة كانت بتقول «القيمة لازم تكون رقم أكبر من صفر (الشحن المجاني مش محتاج قيمة)» — جملة
    // بتطلب حاجة وبتقول إنها مش مطلوبة، والنوع يبقى مستحيل يتعمل من الشاشة. النوع موجود في القاعدة
    // وفي `rawDiscount`، فالحرمان كان في الواجهة بس.
    if (kind !== "free_shipping" && (!Number.isFinite(amount) || amount <= 0)) {
      setNote("القيمة لازم تكون رقم أكبر من صفر (الشحن المجاني مش محتاج قيمة).");
      return;
    }
    if (kind === "percent" && amount > 100) {
      setNote("النسبة مش بتزيد عن 100٪.");
      return;
    }
    setBusy(true);
    setNote(null);
    // Numbers are checked before they reach the database: «-5» used to be stored as a minimum of minus
    // five, which made every order qualify and read as a rule nobody could explain.
    const numeric = (raw: string): number | null => {
      const text = raw.trim();
      if (!text) return null;
      const parsed = Number(text.replace(/[0-9]/g, (d) => String("0123456789".indexOf(d))));
      return Number.isFinite(parsed) ? parsed : Number.NaN;
    };
    // صفر-مقصود: خانة فاضية معناها «مفيش حد أدنى للكوبون» — صفر حقيقي، مش رقم ضايع.
    const minTotalValue = numeric(minTotal) ?? 0;
    const maxUsesValue = numeric(maxUses);
    const perCustomerValue = numeric(perCustomer);
    if (!Number.isFinite(minTotalValue) || minTotalValue < 0) {
      setNote("أقل مبلغ لازم يكون صفر أو أكتر، أو فاضي.");
      return;
    }
    if (maxUsesValue !== null && (!Number.isFinite(maxUsesValue) || maxUsesValue < 1)) {
      setNote("أقصى استخدامات لازم يكون رقم صحيح واحد أو أكتر، أو فاضي (بلا حد).");
      return;
    }
    if (perCustomerValue !== null && (!Number.isFinite(perCustomerValue) || perCustomerValue < 1)) {
      setNote("عدد المرات لكل عميل لازم يكون واحد أو أكتر، أو فاضي (بلا حد).");
      return;
    }
    const fields = {
      code: clean,
      kind,
      value: amount,
      min_total: minTotalValue,
      max_uses: maxUsesValue === null ? null : Math.round(maxUsesValue),
      per_customer: perCustomerValue === null ? null : Math.round(perCustomerValue),
      // The end of the day she picked, so a code that says «ينتهي في ٣٠» still works on the 30th.
      ends_at: endsAt ? new Date(`${endsAt}T23:59:59`).toISOString() : null,
    };
    const write = editing
      ? await supabase().from("coupons").update(fields).eq("id", editing.id).select("id").maybeSingle()
      : await supabase().from("coupons").insert({ workspace_id: workspaceId, ...fields }).select("id").maybeSingle();
    setBusy(false);
    if (write.error) {
      setNote(write.error.message.includes("coupons_workspace_code_idx") ? "الكود ده موجود بالفعل على المتجر." : `الحفظ فشل: ${humanWriteError(write.error)}`);
      return;
    }
    setCode("");
    setEditing(null);
    setNote(editing ? "الكوبون اتعدّل." : "الكوبون اتسجّل.");
    await load();
  }

  async function toggle(row: Coupon) {
    const write = await supabase().from("coupons").update({ active: !row.active }).eq("id", row.id).select("id").maybeSingle();
    if (write.error) {
      setNote(`التغيير فشل: ${humanWriteError(write.error)}`);
      return;
    }
    setRows((list) => list.map((item) => (item.id === row.id ? { ...item, active: !item.active } : item)));
  }

  const active = rows.filter((row) => row.active).length;
  const used = rows.reduce((sum, row) => sum + row.uses_count, 0);

  return (
    <Shell title="الكوبونات">
      <PageHeader
        eyebrow="العروض"
        title="الكوبونات"
        description="أكواد الخصم وحدود استخدامها، والمتجر بيحسبها في السلة."
      />

      <div style={{ display: "grid", gap: "var(--space-5)", minWidth: 0 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Badge tone={total !== null && total > rows.length ? "warning" : "neutral"}>
            {state === "loading" ? "بنقرا…" : state === "error" ? "قراية الكوبونات فشلت" : total === null ? `${rows.length} كوبون (العدد الكلي مش معروف)` : total > rows.length ? `معروض ${rows.length} من ${total.toLocaleString("en-US")} كوبون` : `${total.toLocaleString("en-US")} كوبون`}
          </Badge>
          {state === "ready" ? <Badge tone="success">{active} مفعّل</Badge> : null}
          {state === "ready" ? <Badge tone="info">{used} استخدام</Badge> : null}
        </div>

        {state === "error" ? <Banner tone="error" title="قراية الكوبونات فشلت">{error}</Banner> : null}
        {note ? <Banner tone={note.includes("فشل") || note.includes("لازم") ? "error" : "success"} onClose={() => setNote("")}>{note}</Banner> : null}

        <Card title="كوبون جديد" description="الكود والنوع والقيمة، وبعدها حدود الاستخدام لو ليكي حد.">
          <div style={{ display: "grid", gap: "var(--space-4)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(150px, 100%), 1fr))", gap: "var(--space-3)" }}>
              <Field label="الكود" required htmlFor="coupon-code">
                <input id="coupon-code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="EID10" style={FIELD} />
              </Field>
              <Field label="النوع" htmlFor="coupon-kind">
                <select id="coupon-kind" value={kind} onChange={(event) => setKind(event.target.value as Kind)} style={FIELD}>
                  <option value="percent">نسبة %</option>
                  <option value="fixed">مبلغ ثابت</option>
                  <option value="free_shipping">شحن مجاني</option>
                </select>
              </Field>
              <Field label="القيمة" help={kind === "free_shipping" ? "الشحن المجاني مالوش قيمة." : undefined} htmlFor="coupon-value">
                <input id="coupon-value" value={kind === "free_shipping" ? "0" : value} disabled={kind === "free_shipping"} onChange={(event) => setValue(event.target.value)} inputMode="decimal" style={{ ...FIELD, background: kind === "free_shipping" ? "var(--surface-sunken)" : "var(--surface-card)", color: kind === "free_shipping" ? "var(--text-disabled)" : "var(--text-primary)" }} />
              </Field>
              <Field label="أقل مبلغ للأوردر" htmlFor="coupon-min">
                <input id="coupon-min" value={minTotal} onChange={(event) => setMinTotal(event.target.value)} inputMode="decimal" style={FIELD} />
              </Field>
              <Field label="أقصى استخدامات" help="فاضي = بلا حد" htmlFor="coupon-max">
                <input id="coupon-max" value={maxUses} onChange={(event) => setMaxUses(event.target.value)} inputMode="numeric" style={FIELD} />
              </Field>
              <Field label="لكل عميل" help="فاضي = بلا حد" htmlFor="coupon-per">
                <input id="coupon-per" value={perCustomer} onChange={(event) => setPerCustomer(event.target.value)} inputMode="numeric" style={FIELD} />
              </Field>
              <Field label="ينتهي في" help="فاضي = بلا نهاية" htmlFor="coupon-ends">
                <input id="coupon-ends" type="date" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} style={FIELD} />
              </Field>
            </div>
            <div>
              {readOnly ? (
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>قراءة بس — الكوبونات بتتعدّل بصلاحية تعديل.</span>
              ) : (
                <>
                  <Button loading={busy} disabled={roleLoading || !canEdit} why={roleLoading || !canEdit ? noWriteWhy : undefined} onClick={() => void save()}>{editing ? "احفظي التعديل" : "أضيفي الكوبون"}</Button>
                  {editing ? <Button kind="secondary" onClick={() => { setEditing(null); setCode(""); }}>إلغاء التعديل</Button> : null}
                </>
              )}
            </div>
          </div>
        </Card>

        {state === "ready" && !rows.length ? (
          <Card>
            <EmptyState art="coupons" title="مفيش كوبونات لسه" description="أول كود تضيفيه هيظهر هنا بحالته وعدّاد استخدامه." />
          </Card>
        ) : null}

        {rows.length ? (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "var(--space-2)" }}>
            {rows.map((row) => (
              <li key={row.id} style={{ background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", boxShadow: "var(--shadow-card)", padding: "12px 14px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", minWidth: 0 }}>
                <strong style={{ fontSize: "var(--text-base)", letterSpacing: "0.5px", color: "var(--text-primary)" }}>{row.code}</strong>
                <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{ruleOf(row)}</span>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                  {row.uses_count}{row.max_uses ? ` / ${row.max_uses}` : ""} استخدام
                  {row.per_customer ? ` · ${row.per_customer} لكل عميل` : ""}
                </span>
                <span style={{ marginInlineStart: "auto", display: "flex", gap: 8, alignItems: "center" }}>
                  <Badge tone={row.active ? "success" : "neutral"}>{row.active ? "مفعّل" : "موقوف"}</Badge>
                  <Button
                    kind="secondary"
                    disabled={roleLoading || !canEdit}
                    why={roleLoading || !canEdit ? noWriteWhy : undefined}
                    size="sm"
                    onClick={() => {
                      setEditing(row);
                      setCode(row.code);
                      setKind(row.kind);
                      setValue(String(row.value));
                      // الحد الأدنى المجهول بيسيب الخانة فاضية («مفيش حد أدنى»)، مش «0 ج.م».
                      setMinTotal(row.min_total === null ? "" : String(row.min_total));
                      setMaxUses(row.max_uses === null ? "" : String(row.max_uses));
                      setPerCustomer(row.per_customer === null ? "" : String(row.per_customer));
                      setEndsAt(row.ends_at ? String(row.ends_at).slice(0, 10) : "");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    تعديل
                  </Button>
                  {readOnly ? null : (
                    <>
                      <Button kind="secondary" size="sm" onClick={() => void toggle(row)}>{row.active ? "وقّفيه" : "فعّليه"}</Button>
                      <Button kind="secondary" size="sm" onClick={() => setRemoving(row)}>حذف</Button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
          <Modal
        open={removing !== null}
        title={removing && removing.uses_count > 0 ? "إيقاف الكوبون" : "حذف الكوبون"}
        onClose={() => setRemoving(null)}
        footer={
          <>
            <Button kind="secondary" onClick={() => setRemoving(null)}>إلغاء</Button>
            <Button why={roleLoading || !canEdit ? noWriteWhy : undefined} disabled={roleLoading || !canEdit}
              kind="destructive"
              onClick={async () => {
                const row = removing;
                setRemoving(null);
                if (!row) return;
                // A coupon that was already used is not deleted: its redemptions point at it, and the
                // report of what was discounted would lose the code it names. The dialog says that, so
                // the button does that — a red «امسحيه» under a sentence saying it will not be deleted
                // was the screen arguing with itself.
                if (row.uses_count > 0) {
                  await toggle(row);
                  setNote(`«${row.code}» اتوقف — مش هيقبل استخدام جديد، وسجل استخداماته القديمة فضل زي ما هو.`);
                  return;
                }
                const del = await supabase().from("coupons").delete().eq("id", row.id).select("id");
                if (del.error) { setNote(`الحذف فشل: ${humanWriteError(del.error)}`); return; }
                if (!((del.data ?? []) as unknown[]).length) { setNote("الكوبون ماتمسحش — مفيش صلاحية أو الصف اتغيّر."); return; }
                setNote(`«${row.code}» اتمسح.`);
                await load();
              }}
            >
              {removing && removing.uses_count > 0 ? "أيوه، وقّفيه" : "أيوه، امسحيه"}
            </Button>
          </>
        }
      >
        {removing ? (
          <p style={{ margin: 0, fontSize: "var(--text-13)", lineHeight: 1.9 }}>
            {removing.uses_count > 0
              ? `«${removing.code}» اتستخدم ${removing.uses_count} مرة، فمش هيتمسح — وقّفيه بدل ما تمسحيه.`
              : `«${removing.code}» هيتشال خالص، وأي حد بيستخدمه بعد كده هيترفض.`}
          </p>
        ) : null}
      </Modal>

</Shell>
  );
}
