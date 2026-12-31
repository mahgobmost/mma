// A timeline: what happened, in order, with a tone per event and the reason beside it.
export type TimelineItem = { at: string; title: string; detail?: string; tone?: "ok" | "warn" | "bad" | "muted" };

const TONE: Record<string, string> = { ok: "var(--ok, #0a7)", warn: "#b45309", bad: "var(--destructive)", muted: "var(--muted-foreground)" };

export function Timeline({ items, empty = "مفيش أحداث." }: { items: TimelineItem[]; empty?: string }) {
  if (items.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
      {items.map((item, i) => (
        <li key={`${item.at}-${i}`} style={{ display: "grid", gridTemplateColumns: "16px 1fr", gap: 8, paddingBottom: 10 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: TONE[item.tone ?? "muted"], marginTop: 6 }} />
            {i < items.length - 1 && <span style={{ flex: 1, width: 1, background: "var(--border)" }} />}
          </div>
          <div>
            <p className="text-sm">{item.title}</p>
            {item.detail && <p className="text-xs text-muted">{item.detail}</p>}
            <p className="text-xs text-muted">{new Date(item.at).toLocaleString("ar-EG-u-nu-latn")}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
