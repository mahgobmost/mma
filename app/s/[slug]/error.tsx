"use client";

// When reading a store page fails, the shopper gets a sentence and two ways out — never the error.
//
// The store's own name and colours live in the row that just failed to load, so this boundary cannot
// use them; it speaks plainly instead of guessing a theme and flashing the wrong shop.
import Link from "next/link";

export default function StoreError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const button = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    padding: "0 20px",
    borderRadius: 999,
    border: "1px solid var(--border-default, #ddd)",
    background: "var(--surface-card, #fff)",
    color: "var(--text-primary, #111)",
    fontSize: 14,
    fontWeight: 700,
    textDecoration: "none",
    cursor: "pointer",
  } as const;
  return (
    <div style={{ minHeight: "70vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ display: "grid", gap: 14, maxWidth: 420, textAlign: "center" }}>
        <h1 style={{ margin: 0, fontSize: 22, lineHeight: 1.5 }}>الصفحة مافتحتش</h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.9, color: "var(--text-muted, #666)" }}>
          حصلت مشكلة وإحنا بنقرا المتجر. جرّب تاني، ولو المشكلة كمّلت ارجع للمتجر من الرابط اللي تحت.
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <button type="button" onClick={reset} style={button}>جرّب تاني</button>
          <Link href="/" style={button}>رجّعني للمتجر</Link>
        </div>
      </div>
    </div>
  );
}
