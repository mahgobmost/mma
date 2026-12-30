"use client";
// The COD form on a product page: name, phone, governorate, address, quantity — and the total the
// server computed. The button says what happened, including the reason when it did not.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { egp } from "../../../../../lib/store/money";
import type { StoreTheme } from "../../../../../lib/store/themes";

export default function BuyForm({
  slug,
  productId,
  productName,
  price,
  currency,
  governorates,
  shippingFrom,
  theme,
}: {
  slug: string;
  productId: string;
  productName: string;
  price: number | null;
  currency: string;
  governorates: string[];
  shippingFrom: number | null;
  /** The store's own look: the form is part of the page, not a widget dropped onto it. */
  theme: StoreTheme;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [address, setAddress] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [coupon, setCoupon] = useState("");
  const [couponNote, setCouponNote] = useState<string | null>(null);
  const [discount, setDiscount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [done, setDone] = useState<{ number: string; total: number } | null>(null);

  // A code is priced by the server, never here: the same rules that decide at submit decide here, so
  // a total the shopper sees is a total the order will actually charge.
  async function applyCoupon() {
    if (!coupon.trim()) {
      setDiscount(0);
      setCouponNote(null);
      return;
    }
    setChecking(true);
    setCouponNote(null);
    try {
      const res = await fetch("/api/store/order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, productId, quantity, governorate, coupon, preview: true }),
      });
      const out = (await res.json()) as { ok?: boolean; discount?: number; total?: number; coupon?: string | null; message?: string };
      if (!res.ok || !out.ok) throw new Error(out.message || "الكود مش مظبوط");
      setDiscount(out.discount ?? 0);
      setCouponNote(`الكود ${out.coupon} اتطبق — خصم ${egp(out.discount, currency)} · الإجمالي ${egp(out.total, currency)}`);
    } catch (error) {
      setDiscount(0);
      setCouponNote(error instanceof Error ? error.message : "الكود مش مظبوط");
    } finally {
      setChecking(false);
    }
  }

  async function submit() {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/store/order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, productId, name, phone, governorate, address, quantity, coupon }),
      });
      const out = (await res.json()) as { ok?: boolean; orderId?: string | null; number?: string; total?: number; discount?: number; message?: string };
      if (!res.ok || !out.ok) throw new Error(out.message || "الأوردر ماتسجّلش");
      setDone({ number: out.number ?? "", total: out.total ?? 0 });
      // The confirmation is its own page: the customer can come back to it, and the store's link is
      // on it. The inline box stays as the fallback when the order has no id to point at.
      if (out.orderId) router.push(`/s/${slug}/thanks/${out.orderId}`);
      else setNote(`تم تسجيل الأوردر رقم ${out.number} — الإجمالي ${egp(out.total, currency)}`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "الأوردر ماتسجّلش");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div style={{ border: `1px solid ${theme.line}`, background: theme.card, borderRadius: theme.radius, padding: 16 }}>
        <strong style={{ display: "block", fontSize: 17, color: theme.ink }}>✓ وصلنا أوردرك</strong>
        <p style={{ margin: "8px 0 0", fontSize: 14, color: theme.ink }}>
          رقم الأوردر <strong>{done.number}</strong> · الإجمالي <strong>{egp(done.total, currency)}</strong> · الدفع عند الاستلام.
        </p>
        <p style={{ margin: "6px 0 0", fontSize: 13, color: theme.muted }}>هنكلمك على الرقم اللي كتبته قبل الشحن.</p>
      </div>
    );
  }

  const field = (label: string, node: React.ReactNode) => (
    <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 700, color: theme.ink }}>
      {label}
      {node}
    </label>
  );
  // `minmax(0, 1fr)` on the form and `minWidth: 0` here: a grid column defaults to its widest child's
  // min-content, and the governorate select lists every governorate in one line — which pushed the
  // whole form 60px past a 390 screen and gave the page a horizontal scrollbar.
  const input: React.CSSProperties = {
    minHeight: 44,
    border: `1px solid ${theme.line}`,
    borderRadius: 10,
    padding: "0 10px",
    font: "inherit",
    fontSize: 15,
    minWidth: 0,
    maxWidth: "100%",
    boxSizing: "border-box",
    background: theme.paper,
    color: theme.ink,
    fontFamily: theme.font,
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      style={{ display: "grid", gap: 10, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: 16, background: theme.card, boxShadow: theme.shadow, gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}
    >
      <strong style={{ fontSize: 16, color: theme.ink }}>اطلبي بالدفع عند الاستلام</strong>
      <span style={{ fontSize: 13, color: theme.muted }}>
        {price === null
          ? "المنتج ده مش ليه سعر مسجّل — مش هينفع يتطلب."
          : `${egp(price, currency)}${shippingFrom === null ? "" : shippingFrom === 0 ? " + شحن مجاني" : ` + شحن يبدأ من ${egp(shippingFrom, currency)}`}`}
      </span>
      {field("الاسم", <input value={name} onChange={(e) => setName(e.target.value)} required style={input} />)}
      {field("الموبايل", <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" required style={{ ...input, direction: "ltr" }} />)}
      {field(
        "المحافظة",
        <select value={governorate} onChange={(e) => setGovernorate(e.target.value)} required style={input}>
          <option value="">اختاري المحافظة</option>
          {governorates.map((gov) => (
            <option key={gov} value={gov}>{gov}</option>
          ))}
        </select>,
      )}
      {field("العنوان", <textarea value={address} onChange={(e) => setAddress(e.target.value)} required style={{ ...input, minHeight: 70, padding: 10 }} />)}
      {field(
        "الكمية",
        <input type="number" min={1} max={99} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} style={{ ...input, width: 90 }} />,
      )}
      <div style={{ display: "grid", gap: 6, gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}>
          <input
            value={coupon}
            onChange={(e) => setCoupon(e.target.value)}
            placeholder="كود الخصم (لو معاكي)"
            style={{ ...input, flex: 1, minWidth: 0 }}
            aria-label="كود الخصم"
          />
          <button
            type="button"
            onClick={() => void applyCoupon()}
            disabled={checking || price === null}
            style={{ minHeight: 44, padding: "0 14px", borderRadius: 10, border: `1px solid ${theme.line}`, background: theme.card, color: theme.ink, font: "inherit", fontWeight: 700, fontSize: 14, cursor: checking ? "progress" : "pointer" }}
          >
            {checking ? "بنتأكد…" : "طبّقيه"}
          </button>
        </div>
        {couponNote ? <span style={{ fontSize: 13, fontWeight: 700, color: theme.ink }}>{discount > 0 ? "✓ " : "! "}{couponNote}</span> : null}
      </div>
      <button type="submit" disabled={busy || price === null} style={{ minHeight: 48, borderRadius: theme.button.radius, border: 0, background: price === null ? theme.line : theme.accent, color: price === null ? theme.muted : theme.accentInk, font: "inherit", fontFamily: theme.font, fontWeight: theme.button.weight, fontSize: 16, textTransform: theme.button.transform, cursor: busy ? "progress" : "pointer" }}>
        {busy ? "بنسجّل…" : `اطلبي ${productName}`}
      </button>
      {note ? <span style={{ fontSize: 13, fontWeight: 700, color: theme.ink }}>{note.startsWith("تم") ? "✓ " : "! "}{note}</span> : null}
    </form>
  );
}
