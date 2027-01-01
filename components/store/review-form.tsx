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

  /** علامة «مطلوب»: نجمة صغيرة بتتقال قبل الإرسال، مش بعد ما الفورم يرفض. */
function REQUIRED() {
  return (
    <span aria-hidden="true" style={{ color: "#b42318", marginInlineStart: 4 }}>
      *
    </span>
  );
}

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
        setError(body.message ?? "التقييم ماتحفظش — جرّب تاني.");
        return;
      }
      setDone(true);
      setOpen(false);
    } catch {
      // الـ`finally` كان بيفكّ الزرار وبس: لو الريكوست نفسه فشل أو الرد مش JSON، الوعد بيترفض في
      // السكوت والعميل بيبعت تقييم ومش عارف حصل إيه. الرسالة هنا بتقول إنه ماعرفناش نوصل.
      setError("مش قادرين نبعت التقييم دلوقتي — جرّب تاني بعد شوية.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <p style={{ margin: 0, fontSize: 13, color: theme.ink, fontWeight: 700 }}>
        شكرًا — تقييمك وصل، وهيتنشر بعد مراجعة المتجر.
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
        التقييم بيتفتح للي استلم المنتج بس: اكتب رقم الأوردر والموبايل اللي طلبت بيه، وهنتأكد من عندنا.
      </p>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setRating(star)}
            aria-label={`${star} من 5`}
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
        {/* الحقل المطلوب بيقول إنه مطلوب قبل الإرسال، مش بعده: الخطأ كان بييجي بعد ما العميل يكتب
            كل حاجة ويبعت. والعنوان عربي زي باقي الشاشة — كانوا كلمتين إنجليزي في فورم عربي. */}
        <label style={label}>
          اسمك <REQUIRED />
          <input style={input} value={name} onChange={(event) => setName(event.target.value)} placeholder="محمد" aria-required="true" />
        </label>
        <label style={label}>
          رقم الأوردر <REQUIRED />
          <input style={input} value={orderNo} onChange={(event) => setOrderNo(event.target.value.replace(/[^0-9]/g, ""))} placeholder="1042" inputMode="numeric" aria-required="true" aria-invalid={error && !orderNo.trim() ? true : undefined} />
        </label>
        <label style={label}>
          الموبايل اللي طلبت بيه <REQUIRED />
          <input style={input} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="01xxxxxxxxx" inputMode="tel" dir="ltr" aria-required="true" aria-invalid={error && !phone.trim() ? true : undefined} />
        </label>
      </div>

      <label style={label}>
        كلامك عن المنتج (اختياري)
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={3}
          style={{ ...input, minHeight: 84, resize: "vertical", lineHeight: 1.7 }}
          placeholder="الخامة والمقاس والتوصيل — اللي بيساعد اللي جاي بعده."
        />
      </label>

      {/* `role="alert"`: الرفض بيتقرا فورًا. وقبل كده كان نص عادي — ومش بيتشاف لو الرد مافيهوش رسالة. */}
      {error ? (
        <p role="alert" style={{ margin: 0, fontSize: 13, color: theme.ink, fontWeight: 700 }}>
          {error}
        </p>
      ) : null}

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
          {busy ? "بنبعت…" : "ابعت التقييم"}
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
