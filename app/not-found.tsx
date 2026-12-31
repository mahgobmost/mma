// The answer to a URL this app does not have.
//
// Next's own 404 is a grey English line — «404 This page could not be found.» — and a merchant who typed
// a product address by hand landed on it, in a screen that is otherwise Arabic. The storefront already
// has its own 404 boundary; this is the app's, so every unmatched address answers in the same language
// and points somewhere real instead of a dead end.
import Link from "next/link";

export default function NotFound() {
  return (
    <main
      style={{
        minHeight: "60vh",
        display: "grid",
        placeItems: "center",
        padding: "var(--space-6, 24px)",
        textAlign: "center",
      }}
    >
      <div style={{ maxWidth: 460, display: "grid", gap: 12 }}>
        <p style={{ margin: 0, fontSize: "var(--text-xs, 12px)", color: "var(--text-muted, #6b7280)", fontWeight: 600 }}>
          صفحة 404
        </p>
        <h1 style={{ margin: 0, fontSize: "var(--text-xl, 22px)", color: "var(--text-primary, #111827)" }}>
          الصفحة دي مش موجودة
        </h1>
        <p style={{ margin: 0, fontSize: "var(--text-13, 13px)", color: "var(--text-muted, #6b7280)", lineHeight: 1.7 }}>
          اللينك اللي فتحته مش تابع للتطبيق، أو الصفحة اتغيّر عنوانها. المنتجات بتتفتح من «المنتجات»، والأوردرات من «الأوردرات».
        </p>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 4 }}>
          <Link
            href="/dashboard"
            style={{
              padding: "9px 16px",
              borderRadius: 10,
              background: "var(--accent, #111827)",
              color: "#fff",
              fontSize: "var(--text-13, 13px)",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            → الرئيسية
          </Link>
          <Link
            href="/products"
            style={{
              padding: "9px 16px",
              borderRadius: 10,
              border: "1px solid var(--border, #e5e7eb)",
              color: "var(--text-primary, #111827)",
              fontSize: "var(--text-13, 13px)",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            المنتجات
          </Link>
        </div>
      </div>
    </main>
  );
}
