"use client";
// An order taken on the phone, written the same way the landing form writes one: same fields, same
// checks, same row, and the same arithmetic — the unit price times the quantity, plus the delivery
// price the merchant set for that governorate. Nothing here guesses a number: an empty unit price
// leaves the total empty rather than inventing one.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { GOVERNORATES } from "@/lib/orders/governorates";
import { orderTotal, rateMap, rateValue, type ShippingRow } from "@/lib/orders/shipping";
import { activeWorkspaceId } from "@/lib/workspaces/active";

type Draft = {
  name: string;
  phone: string;
  governorate: string;
  address: string;
  product: string;
  quantity: string;
  unit: string;
  notes: string;
};

const EMPTY: Draft = { name: "", phone: "", governorate: "", address: "", product: "", quantity: "1", unit: "", notes: "" };

function isPhone(value: string): boolean {
  return /^01[0125][0-9]{8}$/.test(value.trim());
}

function NewOrderPage() {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
  const [rates, setRates] = useState<Record<string, number>>({});
  /** The rates read failed: the prices are unknown, which is not the same as free delivery. */
  const [ratesError, setRatesError] = useState<string | null>(null);
  const [ratesAttempt, setRatesAttempt] = useState(0);
  // The order has to belong to a workspace or nobody can see it: the read policy from 0061 hides an
  // order with no owner, so an insert without this writes a row the desk will never show.
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const { supabase } = await import("@/lib/supabase");
      const sb = supabase();
      // The same answer every screen gives: the user's oldest workspace, never a random row.
      const { id: owner } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
      if (!owner) return;
      setWorkspaceId(owner);
      const { data, error: ratesRead } = await sb.from("shipping_rates").select("governorate,price").eq("workspace_id", owner);
      // A failed read is not "every governorate is free". The prices are unknown, the order is still
      // recorded (losing a merchant's order over a failed read is worse), and the row says the shipping
      // was not recorded instead of storing a zero that reads as free delivery.
      if (ratesRead) {
        setRatesError(ratesRead.message);
        setRates({});
        return;
      }
      setRatesError(null);
      setRates(rateMap(data as ShippingRow[] | null));
    })();
  }, [ratesAttempt]);

  // null means "not read", 0 means "the merchant set free shipping". Two different facts.
  const shipping = ratesError ? null : draft.governorate ? rateValue(rates[draft.governorate]) : 0;
  const quantity = Number(draft.quantity);
  const total = draft.unit.trim() === "" ? null : orderTotal(Number(draft.unit), quantity, shipping ?? 0);

  function check(): boolean {
    const next: Partial<Record<keyof Draft, string>> = {};
    if (draft.name.trim().length < 2) next.name = "اكتب اسم العميل";
    if (!isPhone(draft.phone)) next.phone = "رقم مصري ١١ رقم يبدأ بـ010/011/012/015";
    if (!draft.governorate) next.governorate = "اختار المحافظة";
    if (draft.address.trim().length < 10) next.address = "العنوان ١٠ حروف على الأقل";
    if (!Number.isFinite(quantity) || quantity < 1) next.quantity = "الكمية ١ على الأقل";
    if (draft.unit.trim() !== "" && (!Number.isFinite(Number(draft.unit)) || Number(draft.unit) < 0)) {
      next.unit = "سعر الوحدة رقم موجب";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function save() {
    if (!check()) return;
    if (!workspaceId) {
      setNote("مفيش مساحة عمل مرتبطة بحسابك، فالأوردر مش هيتسجّل في مكان يبان.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const { supabase } = await import("@/lib/supabase");
      const qty = Math.floor(quantity);
      const { error } = await supabase().from("landing_orders").insert({
        workspace_id: workspaceId,
        name: draft.name.trim(),
        phone: draft.phone.trim(),
        governorate: draft.governorate,
        address: draft.address.trim(),
        // What the customer actually asked for. A phone order that says «1 عبوة» tells the courier and
         // the drawer nothing, so the product she types wins and the bare count is only the fallback.
        bundle: draft.product.trim() ? `${draft.product.trim()} × ${qty}` : `${qty} عبوة`,
        status: "new",
        total,
        shipping,
        // The parts of the total, so a wrong price can later be corrected at its cause instead of
        // being overwritten as a bare sum.
        quantity: qty,
        unit_price: draft.unit.trim() === "" ? null : Number(draft.unit),
        ...(draft.notes.trim() ? { notes: draft.notes.trim().slice(0, 500) } : {}),
      });
      if (error) {
        setNote(error.message);
        return;
      }
      router.push("/orders");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthGuard>
      <Shell title="أوردر جديد">
        <Link href="/orders" className="text-xs" style={{ display: "inline-block", marginBottom: 10 }}>→ كل الأوردرات</Link>
        <div style={{ display: "grid", gap: 10, maxWidth: 520 }}>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            الاسم
            <input className="field-input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} style={{ width: "100%", marginTop: 4 }} />
            {errors.name && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.name}</span>}
          </label>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            التليفون
            <input className="field-input" type="tel" inputMode="numeric" dir="ltr" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} style={{ width: "100%", marginTop: 4 }} />
            {errors.phone && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.phone}</span>}
          </label>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            المحافظة
            <select className="field-input" value={draft.governorate} onChange={(e) => setDraft({ ...draft, governorate: e.target.value })} style={{ width: "100%", marginTop: 4 }}>
              <option value="">اختار</option>
              {GOVERNORATES.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
            {errors.governorate && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.governorate}</span>}
          </label>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            العنوان
            <textarea className="field-input" rows={2} value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} style={{ width: "100%", marginTop: 4 }} />
            {errors.address && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.address}</span>}
          </label>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            المنتج
            <input className="field-input" value={draft.product} onChange={(e) => setDraft({ ...draft, product: e.target.value })} placeholder="مثال: T Ultra" style={{ width: "100%", marginTop: 4 }} />
          </label>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <label className="text-xs" style={{ fontWeight: 700, flex: "1 1 120px" }}>
              الكمية
              <input className="field-input" type="number" min={1} inputMode="numeric" value={draft.quantity} onChange={(e) => setDraft({ ...draft, quantity: e.target.value })} style={{ width: "100%", marginTop: 4 }} />
              {errors.quantity && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.quantity}</span>}
            </label>
            <label className="text-xs" style={{ fontWeight: 700, flex: "1 1 120px" }}>
              سعر الوحدة (ج.م)
              <input className="field-input" type="number" min={0} inputMode="decimal" dir="ltr" value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} style={{ width: "100%", marginTop: 4 }} />
              {errors.unit && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.unit}</span>}
              {!errors.unit && draft.unit.trim() === "" && (
                <span className="text-muted" style={{ fontSize: 11, fontWeight: 400 }}>اكتب سعر الوحدة عشان الإجمالي يتحسب</span>
              )}
            </label>
          </div>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            ملاحظات
            <textarea className="field-input" rows={2} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} style={{ width: "100%", marginTop: 4 }} />
          </label>
          {ratesError && (
            <p className="text-xs" style={{ border: "1px solid var(--warning-line)", background: "var(--warning-soft)", padding: "8px 10px", borderRadius: 6 }}>
              أسعار الشحن مش مقروءة دلوقتي، فالشحن مش هيتحسب في الإجمالي والأوردر هيتسجل من غير شحن مسجّل — مش بصفر.
              {" "}
              <button type="button" className="underline" onClick={() => setRatesAttempt((n) => n + 1)}>جرّب تقراها تاني</button>
            </p>
          )}
          <div className="card" style={{ padding: 10, fontSize: 13, display: "grid", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="text-muted">الشحن{draft.governorate ? ` — ${draft.governorate}` : ""}</span>
              <span dir="ltr">{!draft.governorate ? "اختار المحافظة" : shipping === null ? "مش مقروء — مش هيتسجل" : shipping === 0 ? "مجاني" : `${shipping} ج.م`}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800 }}>
              <span>الإجمالي</span>
              <span dir="ltr">{total === null ? "—" : `${total.toLocaleString("en-US")} ج.م`}</span>
            </div>
          </div>
          <button className="btn" disabled={busy} onClick={() => void save()}>{busy ? "بيسجّل…" : "سجّل الأوردر"}</button>
          {note && <p className="text-xs" style={{ color: "var(--destructive)" }}>{note}</p>}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <NewOrderPage />;
}
