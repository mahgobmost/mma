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
import { Badge, Banner, Button, Card, EmptyState, Field, PageHeader } from "../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";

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
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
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

  async function load() {
    const read = await supabase()
      .from("coupons")
      .select("id,code,kind,value,min_total,max_uses,uses_count,per_customer,ends_at,active,note")
      .order("created_at", { ascending: false })
      .limit(100);
    if (read.error) {
      setError(humanError(read.error));
      setState("error");
      return;
    }
    setRows((read.data ?? []) as Coupon[]);
    setState("ready");
  }

  useEffect(() => {
    void (async () => {
      const mine = await supabase().from("memberships").select("workspace_id").limit(1).maybeSingle();
      setWorkspaceId((mine.data as { workspace_id?: string } | null)?.workspace_id ?? null);
      await load();
    })();
  }, []);

  async function create() {
    const clean = code.trim().toUpperCase();
    if (!clean) {
      setNote("اكتبي الكود الأول.");
      return;
    }
    if (!workspaceId) {
      setNote("مفيش مساحة عمل على الحساب ده — الكوبون محتاج متجر.");
      return;
    }
    const amount = kind === "free_shipping" ? 0 : Number(value.replace(/[0-9]/g, (d) => String("0123456789".indexOf(d))));
    if (!Number.isFinite(amount) || amount <= 0) {
      setNote("القيمة لازم تكون رقم أكبر من صفر (الشحن المجاني مش محتاج قيمة).");
      return;
    }
    if (kind === "percent" && amount > 100) {
      setNote("النسبة مش بتزيد عن 100٪.");
      return;
    }
    setBusy(true);
    setNote(null);
    const write = await supabase()
      .from("coupons")
      .insert({
        workspace_id: workspaceId,
        code: clean,
        kind,
        value: amount,
        min_total: Number(minTotal || 0) || 0,
        max_uses: maxUses.trim() ? Number(maxUses) : null,
        per_customer: perCustomer.trim() ? Number(perCustomer) : null,
      })
      .select("id")
      .maybeSingle();
    setBusy(false);
    if (write.error) {
      setNote(write.error.message.includes("coupons_workspace_code_idx") ? "الكود ده موجود بالفعل على المتجر." : `الحفظ فشل: ${write.error.message}`);
      return;
    }
    setCode("");
    setNote("الكوبون اتسجّل.");
    await load();
  }

  async function toggle(row: Coupon) {
    const write = await supabase().from("coupons").update({ active: !row.active }).eq("id", row.id).select("id").maybeSingle();
    if (write.error) {
      setNote(`التغيير فشل: ${write.error.message}`);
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
          <Badge tone="neutral">{state === "loading" ? "بنقرا…" : state === "error" ? "قراية الكوبونات فشلت" : `${rows.length} كوبون`}</Badge>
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
            </div>
            <div>
              <Button loading={busy} onClick={() => void create()}>أضيفي الكوبون</Button>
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
                  <Button kind="secondary" size="sm" onClick={() => void toggle(row)}>{row.active ? "وقّفيه" : "فعّليه"}</Button>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Shell>
  );
}
