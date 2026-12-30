// A number with a name on it: the small card a dashboard puts its figures in.
//
// The old `Stat` in components/ui/card.tsx carried two hardcoded hex colours (#0a7 for "ok" and
// #b45309 for "warn"), so the same card read differently from the rest of the app in the light theme
// and again in the dark one. This one is the same card on the design tokens: the number takes the
// token's colour and everything else is the card's own text.
import type { ReactNode } from "react";

export function StatTile({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: ReactNode;
  tone?: "ok" | "warn" | "bad" | "muted";
}) {
  const color =
    tone === "ok"
      ? "var(--success)"
      : tone === "warn"
        ? "var(--warning)"
        : tone === "bad"
          ? "var(--destructive)"
          : "var(--muted-foreground)";
  return (
    <div
      style={{
        border: "1px solid var(--border-default)",
        borderRadius: "var(--radius-card)",
        background: "var(--surface-card)",
        padding: "var(--space-3)",
        minWidth: 0,
      }}
    >
      <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{label}</p>
      <p style={{ margin: "4px 0", fontSize: 22, fontWeight: 800, color, fontVariantNumeric: "tabular-nums" }}>{value}</p>
      {hint ? <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{hint}</p> : null}
    </div>
  );
}
