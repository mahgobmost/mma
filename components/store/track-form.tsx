// The form on «Track order». It asks for two things and nothing else: the order number and the phone.
//
// Every answer the customer sees comes from the server route — the status label, «مفيش أوردر», and the
// failures. Nothing is filled in here, and a network failure says it failed instead of showing an empty
// card that looks like «your order vanished».
"use client";

import { egp } from "../../lib/store/money";
import type { Money } from "../../lib/store/currency";
import { storeDate } from "../../lib/store/dates";
import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import type { StoreTheme } from "../../lib/store/themes";

type Result =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "none"; message: string }
  | {
      kind: "order";
      number: string;
      statusLabel: string;
      createdAt: string;
      total: number | null;
      bundle: string | null;
      governorate: string | null;
    };

export function TrackForm({ slug, theme, currency = null }: { slug: string; theme: StoreTheme; /** عملة المتجر: الإجمالي بيتكتب بعملة المتجر، مش بالجنيه دايمًا. */ currency?: string | Money | null }) {
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<Result>({ kind: "idle" });
  const numberRef = useRef<HTMLInputElement | null>(null);
  const phoneRef = useRef<HTMLInputElement | null>(null);

  const field: CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    border: `1px solid ${theme.line}`,
    borderRadius: theme.radius,
    background: theme.card,
    color: theme.ink,
    fontFamily: theme.font,
    fontSize: theme.body.size,
    padding: "12px 14px",
    textAlign: "right",
  };
  const label: CSSProperties = { fontSize: 13, fontWeight: 700, color: theme.muted, display: "grid", gap: 6 };

  async function submit(event: FormEvent) {
    event.preventDefault();
    setResult({ kind: "loading" });
    try {
      const response = await fetch("/api/store/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, number, phone }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        found?: boolean;
        message?: string;
        order?: { number: string; statusLabel: string; createdAt: string; total: number | null; bundle: string | null; governorate: string | null };
      };
      if (!response.ok || !data.ok) {
        setResult({ kind: "error", message: data.message ?? "مش قادرين نقرا الأوردر دلوقتي — جرّب تاني." });
        // الفوكس على أول حقل ناقص: الرسالة تحت الفورم، والحقل فوق — والمستخدم بيدوّر بنفسه.
        requestAnimationFrame(() => {
          const first = !number.trim() ? numberRef.current : !phone.trim() ? phoneRef.current : null;
          first?.focus();
        });
        return;
      }
      if (!data.found || !data.order) {
        setResult({ kind: "none", message: data.message ?? "مفيش أوردر بالرقم والموبايل دول." });
        return;
      }
      setResult({ kind: "order", ...data.order });
    } catch {
      setResult({ kind: "error", message: "الاتصال قطع — جرّب تاني." });
    }
  }

  const when = result.kind === "order" ? new Date(result.createdAt) : null;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <form onSubmit={submit} style={{ display: "grid", gap: 12, border: `1px solid ${theme.line}`, borderRadius: theme.radius, background: theme.card, padding: 16, boxShadow: "none" }}>
        <label style={label}>
          رقم الأوردر
          <input
            ref={numberRef}
            value={number}
            onChange={(event) => setNumber(event.target.value)}
            placeholder="زي 12"
            inputMode="text"
            autoComplete="off"
            // الحقل الغلط بيتعلّم: الرفض بيرجّع رسالة، والرسالة لازم تبقى مربوطة بالحقل اللي سببها.
            aria-invalid={result.kind === "error" || result.kind === "none" ? !number.trim() || undefined : undefined}
            style={field}
          />
        </label>
        <label style={label}>
          الموبايل اللي طلبت بيه
          <input
            ref={phoneRef}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="01xxxxxxxxx"
            inputMode="tel"
            autoComplete="tel"
            aria-invalid={result.kind === "error" || result.kind === "none" ? !phone.trim() || undefined : undefined}
            style={field}
          />
        </label>
        <button
          type="submit"
          disabled={result.kind === "loading"}
          style={{
            background: theme.accent,
            color: theme.accentInk,
            border: "none",
            borderRadius: theme.button.radius,
            padding: "13px 20px",
            fontWeight: theme.button.weight,
            fontFamily: theme.font,
            fontSize: 15,
            cursor: result.kind === "loading" ? "progress" : "pointer",
            opacity: result.kind === "loading" ? 0.7 : 1,
          }}
        >
          {result.kind === "loading" ? "بندوّر على الأوردر…" : "اعرض حالة الأوردر"}
        </button>
        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: theme.muted }}>
          رقم الأوردر اللي في رسالة التأكيد، والموبايل اللي طلبت بيه — عشان محدش يشوف أوردر مش بتاعه.
        </p>
      </form>

      {result.kind === "error" || result.kind === "none" ? (
        // الرسالة بتتقال لقارئ الشاشة كمان: «مفيش أوردر» مكتوبة في صندوق رمادي مش إعلان، ومين بيستخدم
        // قارئ شاشة مابيعرفش إن حاجة اتقالت أصلًا.
        <div role="alert" style={{ border: `1px solid ${theme.line}`, borderRadius: theme.radius, background: theme.card, padding: 16, fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.ink }}>
          {result.message}
        </div>
      ) : null}

      {result.kind === "order" ? (
        <div style={{ border: `1px solid ${theme.line}`, borderRadius: theme.radius, background: theme.card, padding: 16, display: "grid", gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: theme.muted }}>أوردر #{result.number}</span>
          <strong style={{ fontSize: 20, fontWeight: 800 }}>{result.statusLabel}</strong>
          <div style={{ display: "grid", gap: 8, fontSize: 14 }}>
            {result.bundle ? <Row theme={theme} label="اللي طلبته" value={result.bundle} /> : null}
            {result.governorate ? <Row theme={theme} label="المحافظة" value={result.governorate} /> : null}
            <Row theme={theme} label="الإجمالي" value={result.total === null ? "مش مسجّل" : egp(result.total, currency ?? undefined)} />
            <Row
              theme={theme}
              label="تاريخ الأوردر"
              value={storeDate(when) || "—"}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function Row({ theme, label, value }: { theme: StoreTheme; label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, borderBottom: `1px solid ${theme.line}`, paddingBottom: 8 }}>
      <span style={{ color: theme.muted }}>{label}</span>
      {/* The card sits inside an LTR box, and a date written «31 ديسمبر 2026» laid out there as
          «31 2026 ديسمبر» — the year between the day and the month, measured on the live card by
          reading the position of each word. An isolated RTL run keeps the words in the order a shopper
          reads them; the same isolation leaves «2,955 ج.م» reading correctly. */}
      <bdi dir="rtl" style={{ fontWeight: 700 }}>{value}</bdi>
    </div>
  );
}
