"use client";
// The COD form on a product page: name, phone, governorate, address, quantity — and the total the
// server computed. The button says what happened, including the reason when it did not.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { egp } from "../../../../../lib/store/money";
import { saveCart } from "../../../../../lib/store/cart-capture";
import type { StoreTheme } from "../../../../../lib/store/themes";

type BuyVariant = { id: string; label: string; price: number | null; stock: number | null };

export default function BuyForm({
  slug,
  productId,
  productName,
  price,
  currency,
  governorates,
  rates,
  shippingFrom,
  variants = [],
  theme,
}: {
  slug: string;
  productId: string;
  productName: string;
  price: number | null;
  currency: string;
  governorates: string[];
  /** What each governorate actually costs. A place with no rate is shown and refused, never hidden. */
  rates: Record<string, number>;
  shippingFrom: number | null;
  /** The sizes, colours or packs this product is sold in. Empty for a product with one option. */
  variants?: BuyVariant[];
  /** The store's own look: the form is part of the page, not a widget dropped onto it. */
  theme: StoreTheme;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [address, setAddress] = useState("");
  const [quantity, setQuantity] = useState(1);
  // Which option the customer picked. A product sold in sizes has no single price and no single
  // product line: the order has to say «أسود · M», not just the product's name.
  const [variantId, setVariantId] = useState("");
  const chosen = variants.find((variant) => variant.id === variantId) ?? null;
  const unitPrice = chosen?.price ?? price;
  const needsVariant = variants.length > 0;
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
        body: JSON.stringify({ slug, productId, quantity, governorate, coupon, variantId: variantId || null, preview: true }),
      });
      const out = (await res.json()) as { ok?: boolean; discount?: number; total?: number; coupon?: string | null; message?: string };
      if (!res.ok || !out.ok) throw new Error(out.message || "That code is not valid");
      setDiscount(out.discount ?? 0);
      setCouponNote(`Code ${out.coupon} applied — ${egp(out.discount, currency)} off · total ${egp(out.total, currency)}`);
    } catch (error) {
      setDiscount(0);
      setCouponNote(error instanceof Error ? error.message : "That code is not valid");
    } finally {
      setChecking(false);
    }
  }

  async function submit() {
    if (needsVariant && !variantId) {
      setNote("Choose the size or colour first.");
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/store/order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, productId, name, phone, governorate, address, quantity, coupon, variantId: variantId || null }),
      });
      const out = (await res.json()) as { ok?: boolean; orderId?: string | null; number?: string; total?: number; discount?: number; message?: string };
      if (!res.ok || !out.ok) throw new Error(out.message || "The order was not saved");
      setDone({ number: out.number ?? "", total: out.total ?? 0 });
      // The confirmation is its own page: the customer can come back to it, and the store's link is
      // on it. The inline box stays as the fallback when the order has no id to point at.
      if (out.orderId) router.push(`/s/${slug}/thanks/${out.orderId}`);
      else setNote(`Order ${out.number} placed — total ${egp(out.total, currency)}`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "The order was not saved");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div style={{ border: `1px solid ${theme.line}`, background: theme.card, borderRadius: theme.radius, padding: 16 }}>
        <strong style={{ display: "block", fontSize: 17, color: theme.ink }}>✓ We have your order</strong>
        <p style={{ margin: "8px 0 0", fontSize: 14, color: theme.ink }}>
          Order <strong>{done.number}</strong> · total <strong>{egp(done.total, currency)}</strong> · cash on delivery.
        </p>
        <p style={{ margin: "6px 0 0", fontSize: 13, color: theme.muted }}>We call the number you gave us before shipping.</p>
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
      // The browser's own validation speaks the page's language, which here is Arabic — and its grey
      // bubble is not the shop's voice. The form checks its own fields and says what is missing.
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const missing = !name.trim() ? "اكتبي الاسم." : !phone.trim() ? "اكتبي رقم الموبايل." : !governorate ? "اختاري المحافظة." : !address.trim() ? "اكتبي العنوان." : null;
        if (missing) { setNote(missing); return; }
        void submit();
      }}
      style={{ display: "grid", gap: 10, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: 16, background: theme.card, gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}
    >
      <strong style={{ fontSize: 16, color: theme.ink }}>أطلبي بالدفع عند الاستلام</strong>
      <span style={{ fontSize: 13, color: theme.muted }}>
        {unitPrice === null
          ? "المنتج ده لسه من غير سعر، فمش هينفع يتطلب."
          : `${egp(unitPrice, currency)}${chosen ? ` · ${chosen.label}` : ""}${shippingFrom === null ? "" : shippingFrom === 0 ? " + شحن مجاني" : ` + shipping from ${egp(shippingFrom, currency)}`}`}
      </span>
      {needsVariant ? (
        <div style={{ display: "grid", gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: theme.ink }}>اختاري الخيار</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {variants.map((variant) => {
              const soldOut = variant.stock !== null && variant.stock <= 0;
              const active = variant.id === variantId;
              return (
                <button
                  key={variant.id}
                  type="button"
                  disabled={soldOut}
                  onClick={() => setVariantId(variant.id)}
                  aria-pressed={active}
                  style={{
                    minHeight: 44,
                    padding: "0 14px",
                    borderRadius: 10,
                    border: `1px solid ${active ? theme.accent : theme.line}`,
                    background: active ? theme.accent : theme.paper,
                    color: active ? theme.accentInk : soldOut ? theme.muted : theme.ink,
                    font: "inherit",
                    fontFamily: theme.font,
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: soldOut ? "not-allowed" : "pointer",
                    opacity: soldOut ? 0.5 : 1,
                  }}
                >
                  {soldOut ? `${variant.label} — sold out` : variant.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      {field("الاسم", <input value={name} onChange={(e) => setName(e.target.value)} required style={input} />)}
      {field("الموبايل", <input value={phone} onChange={(e) => { setPhone(e.target.value); if (/^0?1[0-9]{9}$/.test(e.target.value.replace(/[\s-]/g, ""))) saveCart(slug, [{ productId, qty: quantity, ...(variantId ? { variantId } : {}) }], e.target.value); }} inputMode="tel" required style={{ ...input, direction: "ltr" }} />)}
      {field(
        "Governorate",
        <select value={governorate} onChange={(e) => setGovernorate(e.target.value)} required style={input}>
          <option value="">Choose your governorate</option>
          {governorates.map((gov) => (
            <option key={gov} value={gov} disabled={!Number.isFinite(rates[gov])}>
              {gov}{Number.isFinite(rates[gov]) ? "" : " — not delivered yet"}
            </option>
          ))}
        </select>,
      )}
      {field("العنوان", <textarea value={address} onChange={(e) => setAddress(e.target.value)} required style={{ ...input, minHeight: 70, padding: 10 }} />)}
      {field(
        "Quantity",
        <input type="number" min={1} max={99} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} style={{ ...input, width: 90 }} />,
      )}
      <div style={{ display: "grid", gap: 6, gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}>
          <input
            value={coupon}
            onChange={(e) => setCoupon(e.target.value)}
            placeholder="Discount code (optional)"
            style={{ ...input, flex: 1, minWidth: 0 }}
            aria-label="Discount code"
          />
          <button
            type="button"
            onClick={() => void applyCoupon()}
            disabled={checking || unitPrice === null}
            style={{ minHeight: 44, padding: "0 14px", borderRadius: 10, border: `1px solid ${theme.line}`, background: theme.card, color: theme.ink, font: "inherit", fontWeight: 700, fontSize: 14, cursor: checking ? "progress" : "pointer" }}
          >
            {checking ? "Checking…" : "Apply"}
          </button>
        </div>
        {couponNote ? <span style={{ fontSize: 13, fontWeight: 700, color: theme.ink }}>{discount > 0 ? "✓ " : ""}{couponNote}</span> : null}
      </div>
      <button type="submit" disabled={busy || unitPrice === null} style={{ minHeight: 48, borderRadius: theme.button.radius, border: 0, background: unitPrice === null ? theme.line : theme.accent, color: unitPrice === null ? theme.muted : theme.accentInk, font: "inherit", fontFamily: theme.font, fontWeight: theme.button.weight, fontSize: 16, textTransform: theme.button.transform, cursor: busy ? "progress" : "pointer" }}>
        {busy ? "Placing…" : `Place order — ${productName}`}
      </button>
      {note ? <span style={{ fontSize: 13, fontWeight: 700, color: theme.ink }}>{note.startsWith("✓") || note.startsWith("Order") ? "✓ " : ""}{note}</span> : null}
    </form>
  );
}
