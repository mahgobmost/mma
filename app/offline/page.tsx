// الشاشة اللي بتظهر لما الشبكة تقطع والتطبيق متثبت.
//
// It is the only page the service worker keeps: everything else on this app is live data under a
// session, and a stored copy of a live screen is a screen from another moment. This one says what
// happened and offers the one action that can work without a connection — trying again.
import type { Metadata } from "next";

export const metadata: Metadata = { title: "مفيش شبكة — Brandmind", robots: { index: false } };

export default function Offline() {
  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "var(--surface-page)",
        color: "var(--text-primary)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          background: "var(--surface-card)",
          border: "1px solid var(--border-hair)",
          borderRadius: "var(--radius-card)",
          boxShadow: "var(--shadow-card)",
          padding: 28,
          display: "grid",
          gap: 12,
          textAlign: "center",
        }}
      >
        <div
          aria-hidden="true"
          style={{
            width: 56,
            height: 56,
            margin: "0 auto",
            borderRadius: 16,
            background: "var(--accent-soft)",
            color: "var(--accent-text)",
            display: "grid",
            placeItems: "center",
            fontSize: 26,
            fontWeight: 700,
          }}
        >
          !
        </div>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>مفيش اتصال بالشبكة</h1>
        <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.8 }}>
          التطبيق شغّال، بس مفيش إنترنت في اللحظة دي. الأرقام والشاشات كلها بتيجي من السيرفر، فمفيش حاجة قديمة
          هتتعرض مكان الحقيقية.
        </p>
        <a
          href="/dashboard"
          style={{
            marginTop: 4,
            display: "inline-block",
            padding: "10px 18px",
            borderRadius: 12,
            background: "var(--accent-solid)",
            color: "var(--text-on-accent)",
            fontWeight: 700,
            fontSize: 14,
            textDecoration: "none",
          }}
        >
          جرّب تاني
        </a>
      </div>
    </main>
  );
}
