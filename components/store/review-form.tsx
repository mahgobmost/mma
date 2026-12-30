"use client";
// Writing a review, on the storefront, with the shop's own colours.
//
// The form asks for the order number and the phone the order was placed with, because a rating here
// has to belong to a real delivered order. The server checks both against its own rows and refuses
// the rest; this form only collects them and says what the server answered.
import { useState } from "react";
import type { StoreTheme } from "@/lib/store/themes";

const STAR_LABELS = ["", "وحش", "مقبول", "كويس", "حلو", "ممتاز"];

export function ReviewForm({ slug, productId, theme }: { slug: string; productId: string; theme: StoreTheme }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [name, setName] = useState("");
  const [orderNo, setOrderNo] = useState("");
  const [phone, setPhone] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const input: React.CSSProperties = {
    width: "100%",
    minHeight: 44,
    padding: "10px 12px",
    borderRadius: theme.radius,
    border: `1px solid ${theme.line}`,
    background: theme.card,
    color: theme.ink,
    fontSize: 14,
    fontFamily: theme.font,
  };
  const label: React.CSSProperties = { display: "grid", gap: 6, fontSize: 12, color: theme.muted };

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/store/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, productId, rating, body: text, name, orderNo, phone }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!res.ok || !body.ok) {
        setError(body.message ?? "The review was not saved — try again.");
        return;
      }
      setDone(true);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <p style={{ margin: 0, fontSize: 13, color: theme.ink, fontWeight: 700 }}>
        شكرًا — التقييم اتسجل وظهر على الصفحة.
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          minHeight: 44,
          padding: "0 16px",
          borderRadius: theme.radius,
          border: `1px solid ${theme.line}`,
          background: "transparent",
          color: theme.ink,
          fontSize: 13,
          fontWeight: 700,
          cursor: "pointer",
          fontFamily: theme.font,
        }}
      >
        اكتب تقييمك
      </button>
    );
  }

  return (
    <div style={{ display: "grid", gap: 10, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: 14, background: theme.card }}>
      <p style={{ margin: 0, fontSize: 12, color: theme.muted, lineHeight: 1.7 }}>
        التقييم بيتفتح للي استلم المنتج بس: اكتب رقم Order وPhone اللي طلبت بيه، وهنتأكد من عندنا.
      </p>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setRating(star)}
            aria-label={`${star} من ٥`}
            aria-pressed={rating === star}
            style={{
              width: 44,
              height: 44,
              borderRadius: theme.radius,
              border: `1px solid ${rating >= star ? theme.accent : theme.line}`,
              background: rating >= star ? theme.accent : "transparent",
              color: rating >= star ? theme.accentInk : theme.muted,
              fontSize: 18,
              cursor: "pointer",
            }}
          >
            ★
          </button>
        ))}
        {rating > 0 ? <span style={{ fontSize: 12, color: theme.muted }}>{STAR_LABELS[rating]}</span> : null}
      </div>

      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
        <label style={label}>
          اسمك
          <input style={input} value={name} onChange={(event) => setName(event.target.value)} placeholder="محمد" />
        </label>
        <label style={label}>
          رقم Order
          <input style={input} value={orderNo} onChange={(event) => setOrderNo(event.target.value.replace(/[^0-9]/g, ""))} placeholder="1042" inputMode="numeric" />
        </label>
        <label style={label}>
          Phone اللي طلبت بيه
          <input style={input} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="01xxxxxxxxx" inputMode="tel" dir="ltr" />
        </label>
      </div>

      <label style={label}>
        كلامك عن المنتج (اختياري)
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={3}
          style={{ ...input, minHeight: 84, resize: "vertical", lineHeight: 1.7 }}
          placeholder="Material, size and delivery — what helps the next shopper."
        />
      </label>

      {error ? <p style={{ margin: 0, fontSize: 13, color: theme.ink, fontWeight: 700 }}>{error}</p> : null}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy || rating === 0}
          style={{
            minHeight: 44,
            padding: "0 18px",
            borderRadius: theme.radius,
            border: 0,
            background: theme.accent,
            color: theme.accentInk,
            fontSize: 14,
            fontWeight: 700,
            cursor: busy || rating === 0 ? "not-allowed" : "pointer",
            opacity: busy || rating === 0 ? 0.6 : 1,
            fontFamily: theme.font,
          }}
        >
          {busy ? "Sending…" : "Send the review"}
        </button>
        <button
          type="button"
          onClick={() => { setOpen(false); setError(null); }}
          style={{ minHeight: 44, padding: "0 14px", borderRadius: theme.radius, border: `1px solid ${theme.line}`, background: "transparent", color: theme.muted, fontSize: 13, cursor: "pointer", fontFamily: theme.font }}
        >
          إلغاء
        </button>
      </div>
    </div>
  );
}
