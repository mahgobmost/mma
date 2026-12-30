"use client";
// The last boundary: the root layout itself failed. No shell, no tokens from a parent — so the
// colours are the ones the app uses, written once here, and the only actions are retry and reload.
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    const text = `${error?.name ?? ""} ${error?.message ?? ""}`;
    if (!/ChunkLoadError|Failed to load chunk/i.test(text)) return;
    try {
      const key = "chunk-reload-at";
      const at = Number(sessionStorage.getItem(key) ?? 0);
      if (Date.now() - at < 30000) return;
      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    } catch {
      /* nothing to do without storage */
    }
  }, [error]);

  return (
    <html lang="ar" dir="rtl">
      <body style={{ margin: 0, background: "#f5f7f6", fontFamily: '"IBM Plex Sans Arabic", system-ui, sans-serif', color: "#0f1b14" }}>
        <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
          <div style={{ maxWidth: 480, display: "grid", gap: 12, textAlign: "center", background: "#ffffff", border: "1px solid #e2e6e3", borderRadius: 14, padding: 24 }}>
            <strong style={{ fontSize: 20 }}>السايت وقع وهو بيفتح</strong>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.8, color: "#4a5568" }}>
              غالبًا تحديث نزل وانت فاتح الصفحة. إعادة التحميل بتحل معظم الحالات دي.
            </p>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button type="button" onClick={() => window.location.reload()} style={{ minHeight: 40, padding: "0 16px", borderRadius: 10, border: "1px solid #0f7a45", background: "#0f7a45", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                إعادة تحميل
              </button>
              <button type="button" onClick={reset} style={{ minHeight: 40, padding: "0 16px", borderRadius: 10, border: "1px solid #d5dbd7", background: "#fff", color: "#0f1b14", fontWeight: 700, cursor: "pointer" }}>
                جرّب تاني
              </button>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
