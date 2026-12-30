"use client";
// What a person sees when a screen fails to render.
//
// A deploy replaces the chunk files under a tab that is already open, so the next navigation can fail
// with ChunkLoadError and, without this boundary, the page renders empty with the error printed as
// text. Here it is a sentence and two buttons: retry the segment, or reload once — the reload is
// guarded so a genuinely broken build cannot loop.
import { useEffect, useState } from "react";

const KEY = "chunk-reload-at";

function isChunkError(error: Error & { name?: string }): boolean {
  const text = `${error?.name ?? ""} ${error?.message ?? ""}`;
  return /ChunkLoadError|Loading chunk [\w-]+ failed|Failed to load chunk/i.test(text);
}

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    if (!isChunkError(error)) return;
    try {
      const at = Number(sessionStorage.getItem(KEY) ?? 0);
      if (Date.now() - at < 30000) return; // one automatic reload per half minute, never a loop
      sessionStorage.setItem(KEY, String(Date.now()));
      setReloading(true);
      window.location.reload();
    } catch {
      /* no sessionStorage: the buttons below still work */
    }
  }, [error]);

  const chunk = isChunkError(error);

  return (
    <div style={{ minHeight: "60vh", display: "grid", placeItems: "center", padding: "var(--space-8) var(--space-4)", background: "var(--surface-page)" }}>
      <div style={{ maxWidth: 520, width: "100%", display: "grid", gap: 12, textAlign: "center", background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", padding: "var(--space-6)", boxShadow: "var(--shadow-card)" }}>
        <strong style={{ fontFamily: "var(--font-heading)", fontSize: "var(--text-xl)", color: "var(--text-primary)" }}>
          {chunk ? "الصفحة محتاجة تحديث" : "الصفحة وقعت وهي بتترسم"}
        </strong>
        <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
          {chunk
            ? "نزل تحديث جديد للسايت وانت فاتح الصفحة. إعادة تحميل واحدة بتحل الموضوع."
            : "حصل خطأ مش متوقع في الصفحة دي. جرّب تاني، ولو اتكرر بلّغني بالخطوة اللي عملتها."}
        </p>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ minHeight: 40, padding: "0 16px", borderRadius: "var(--radius-field)", border: "1px solid var(--accent)", background: "var(--accent)", color: "var(--on-accent)", fontWeight: 700, fontSize: "var(--text-13)", cursor: "pointer", fontFamily: "var(--font-body)" }}
          >
            {reloading ? "بيعيد التحميل…" : "إعادة تحميل"}
          </button>
          <button
            type="button"
            onClick={reset}
            style={{ minHeight: 40, padding: "0 16px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", fontWeight: 700, fontSize: "var(--text-13)", cursor: "pointer", fontFamily: "var(--font-body)" }}
          >
            جرّب تاني
          </button>
        </div>
        {error?.digest ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", direction: "ltr" }}>{error.digest}</span> : null}
      </div>
    </div>
  );
}
