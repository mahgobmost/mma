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
import { supabase } from "@/lib/supabase";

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
      setError(read.error.message);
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
    const amount = kind === "free_shipping" ? 0 : Number(value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
    if (!Number.isFinite(amount) || amount <= 0) {
      setNote("القيمة لازم تكون رقم أكبر من صفر (الشحن المجاني مش محتاج قيمة).");
      return;
    }
    if (kind === "percent" && amount > 100) {
      setNote("النسبة مش بتزيد عن ١٠٠٪.");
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
      <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
        <section style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "baseline", fontSize: 13, color: "#4b5563" }}>
          <strong style={{ color: "#111111", fontSize: 15 }}>
            {state === "loading" ? "بنقرا…" : state === "error" ? "قراية الكوبونات فشلت" : `${rows.length} كوبون`}
          </strong>
          {state === "ready" ? <span>· {active} مفعّل · {used} استخدام</span> : null}
        </section>
        {state === "error" ? <p style={{ color: "#a11", fontWeight: 700 }}>{error}</p> : null}
        {note ? <p style={{ fontSize: 14, fontWeight: 700, color: note.includes("فشل") || note.includes("لازم") ? "#a11" : "#1f3b2c" }}>{note}</p> : null}

        <section style={{ background: "#fff", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 12, padding: 16, display: "grid", gap: 12, minWidth: 0 }}>
          <strong style={{ fontSize: 15 }}>كوبون جديد</strong>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(150px, 100%), 1fr))", gap: 10 }}>
            <label style={LABEL}>
              الكود
              <input value={code} onChange={(event) => setCode(event.target.value)} placeholder="EID10" style={FIELD} />
            </label>
            <label style={LABEL}>
              النوع
              <select value={kind} onChange={(event) => setKind(event.target.value as Kind)} style={FIELD}>
                <option value="percent">نسبة %</option>
                <option value="fixed">مبلغ ثابت</option>
                <option value="free_shipping">شحن مجاني</option>
              </select>
            </label>
            <label style={LABEL}>
              القيمة
              <input value={kind === "free_shipping" ? "0" : value} disabled={kind === "free_shipping"} onChange={(event) => setValue(event.target.value)} inputMode="decimal" style={{ ...FIELD, background: kind === "free_shipping" ? "#f3f4f6" : "#fff" }} />
            </label>
            <label style={LABEL}>
              أقل مبلغ للأوردر
              <input value={minTotal} onChange={(event) => setMinTotal(event.target.value)} inputMode="decimal" style={FIELD} />
            </label>
            <label style={LABEL}>
              أقصى استخدامات (فاضي = بلا حد)
              <input value={maxUses} onChange={(event) => setMaxUses(event.target.value)} inputMode="numeric" style={FIELD} />
            </label>
            <label style={LABEL}>
              لكل عميل (فاضي = بلا حد)
              <input value={perCustomer} onChange={(event) => setPerCustomer(event.target.value)} inputMode="numeric" style={FIELD} />
            </label>
          </div>
          <button
            type="button"
            onClick={() => void create()}
            disabled={busy}
            style={{ justifySelf: "start", background: "#1f3b2c", color: "#fff", border: "none", borderRadius: 10, padding: "11px 20px", fontWeight: 700, fontSize: 14, cursor: busy ? "default" : "pointer" }}
          >
            {busy ? "بنحفظ…" : "أضيفي الكوبون"}
          </button>
        </section>

        {state === "ready" && !rows.length ? <p style={{ fontSize: 14, color: "#4b5563" }}>مفيش كوبونات لسه — أول كود تضيفيه هيظهر هنا.</p> : null}

        {rows.length ? (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
            {rows.map((row) => (
              <li key={row.id} style={{ background: "#fff", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 12, padding: "12px 14px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", minWidth: 0 }}>
                <strong style={{ fontSize: 15, letterSpacing: "0.5px" }}>{row.code}</strong>
                <span style={{ fontSize: 13, color: "#4b5563" }}>{ruleOf(row)}</span>
                <span style={{ fontSize: 12, color: "#6b7280" }}>
                  {row.uses_count}{row.max_uses ? ` / ${row.max_uses}` : ""} استخدام
                  {row.per_customer ? ` · ${row.per_customer} لكل عميل` : ""}
                </span>
                <span style={{ marginInlineStart: "auto", display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: row.active ? "#1f3b2c" : "#9ca3af" }}>{row.active ? "مفعّل" : "موقوف"}</span>
                  <button
                    type="button"
                    onClick={() => void toggle(row)}
                    style={{ background: row.active ? "#f3f4f6" : "#1f3b2c", color: row.active ? "#374151" : "#fff", border: "none", borderRadius: 8, padding: "7px 12px", fontWeight: 700, fontSize: 13, cursor: "pointer" }}
                  >
                    {row.active ? "وقّفيه" : "فعّليه"}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Shell>
  );
}
