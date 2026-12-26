// A card: the one box every screen uses, so a page never invents its own frame.
import type { ReactNode } from "react";

export function Card({ title, note, actions, children }: { title?: string; note?: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <section className="card" style={{ padding: 14 }}>
      {(title || actions) && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {note && <p className="text-sm text-muted" style={{ marginBottom: 8 }}>{note}</p>}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "ok" | "warn" | "bad" | "muted" }) {
  const color = tone === "ok" ? "var(--ok, #0a7)" : tone === "warn" ? "#b45309" : tone === "bad" ? "var(--destructive)" : "var(--muted-foreground)";
  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 12 }}>
      <p className="text-xs text-muted">{label}</p>
      <p style={{ fontSize: 22, fontWeight: 800, margin: "4px 0", color }}>{value}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}
