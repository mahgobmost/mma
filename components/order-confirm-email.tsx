"use client";
// «ابعت تأكيد الأوردر» من تفاصيل الأوردر.
//
// الرسالة بتتبعت من السيرفر بمفتاح بريفو، والشاشة بتقول الحقيقة: اتبعتت لمين، ولا فشلت وليه. العنوان اللي
// على الأوردر بيتملا لوحده، ولو مفيش (أوردر جاله بالتليفون) التاجر بيكتبه هنا وبيتحفظ على الأوردر بعد النجاح.
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";

export function OrderConfirmEmail({ orderId, email }: { orderId: string; email: string | null }) {
  const [value, setValue] = useState(email ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function send() {
    setBusy(true);
    setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      if (!token) throw new Error("الجلسة انتهت — سجّل دخول تاني.");
      const res = await fetch("/api/orders/confirm-email", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId, email: value.trim() || undefined }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; to?: string; message?: string };
      if (!res.ok || body.ok === false) throw new Error(body.message || "الإيميل مابعتش.");
      setNote({ tone: "ok", text: `الإيميل اتبعت لـ${body.to ?? value.trim()}.` });
    } catch (caught) {
      setNote({ tone: "error", text: humanError(caught) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="eo-d-card kit-card">
      <header>
        <h3>تأكيد الإيميل</h3>
        <span className="eo-d-tag">{email ? "على الأوردر" : "مش مسجّل"}</span>
      </header>
      <div style={{ display: "grid", gap: 10, padding: "12px 16px" }}>
        <label style={{ display: "grid", gap: 6, fontSize: "var(--text-13)" }}>
          إيميل العميل
          <input
            type="email"
            dir="ltr"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="customer@example.com"
            style={{ fontFamily: "inherit", fontSize: "var(--text-13)", padding: "8px 10px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)" }}
          />
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {/* A disabled button with no reason is a dead end: the badge said «مش مسجّل», the button said
              nothing, and the one fact that unlocks it — the empty email box above — was never named. */}
          <button
            type="button"
            className="eo-d-btn"
            disabled={busy || !value.trim()}
            title={!value.trim() ? "اكتب إيميل العميل الأول" : undefined}
            aria-describedby="confirm-email-why"
            onClick={() => void send()}
          >
            {busy ? "بيبعت…" : "ابعت تأكيد الأوردر"}
          </button>
          <span id="confirm-email-why" style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
            {!value.trim()
              ? "اكتب إيميل العميل في الخانة فوق — الزرار بيفتح لما يكون فيه إيميل. فيه رقم الأوردر والمنتجات والإجمالي وطريقة الدفع."
              : "فيه رقم الأوردر والمنتجات والإجمالي وطريقة الدفع."}
          </span>
        </div>
        {note ? (
          <p
            role="status"
            style={{
              margin: 0,
              fontSize: "var(--text-13)",
              background: note.tone === "ok" ? "var(--success-soft)" : "var(--error-soft)",
              border: `1px solid ${note.tone === "ok" ? "var(--success-line)" : "var(--error-line)"}`,
              borderRadius: "var(--radius-field)",
              padding: "8px 10px",
            }}
          >
            {note.text}
          </p>
        ) : null}
      </div>
    </section>
  );
}
