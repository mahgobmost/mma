"use client";
// The box on the locked shop: one word, one button, and a refusal that says the word was wrong.
//
// It posts to the route that checks the hash and sets the signed cookie; the page itself never compares
// anything, so a visitor cannot read the answer out of the markup.
import { useState } from "react";

export default function GateForm({ slug, accent, ink }: { slug: string; accent: string; ink: string }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/storefront/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "unlock", slug, password }),
      });
      const out = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !out.ok) {
        setError(out.message ?? "كلمة السر غلط — جرّب تاني.");
        return;
      }
      window.location.reload();
    } catch {
      setError("مقدرناش نتأكد دلوقتي — جرّب تاني.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 10, width: "100%", maxWidth: 320 }}>
      <input
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="كلمة سر المتجر"
        aria-label="كلمة سر المتجر"
        autoComplete="current-password"
        style={{ minHeight: 44, padding: "0 12px", borderRadius: 10, border: "1px solid #d5d9e0", font: "inherit", color: ink }}
      />
      <button
        type="submit"
        disabled={busy || !password}
        style={{ minHeight: 44, borderRadius: 10, border: 0, background: accent, color: "#fff", font: "inherit", fontWeight: 700, cursor: busy ? "progress" : "pointer" }}
      >
        {busy ? "بنتأكد…" : "افتح المتجر"}
      </button>
      {error ? <div role="alert" style={{ color: "#b42318", fontSize: 13 }}>{error}</div> : null}
    </form>
  );
}
