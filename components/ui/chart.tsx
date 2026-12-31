// Two charts, drawn as SVG: no library, no client bundle, and an empty series says so.
export type Point = { label: string; value: number | null };

export function BarChart({ points, height = 160, unit = "" }: { points: Point[]; height?: number; unit?: string }) {
  const known = points.filter((p) => typeof p.value === "number" && Number.isFinite(p.value));
  if (known.length === 0) return <p className="text-sm text-muted">مفيش أرقام للرسم.</p>;
  const max = Math.max(...known.map((p) => p.value as number), 1);
  const width = Math.max(240, points.length * 56);
  const bar = width / Math.max(points.length, 1) - 10;
  return (
    <svg width={width} height={height} role="img">
      {points.map((point, i) => {
        const value = point.value;
        const h = typeof value === "number" && Number.isFinite(value) ? Math.round((value / max) * (height - 40)) : 0;
        return (
          <g key={`${point.label}-${i}`}>
            <rect x={i * (bar + 10) + 5} y={height - 24 - h} width={bar} height={h} fill="var(--primary)" opacity={typeof value === "number" ? 0.85 : 0.15} rx={4} />
            <text x={i * (bar + 10) + 5 + bar / 2} y={height - 8} textAnchor="middle" fontSize={10} fill="var(--muted-foreground)">
              {point.label}
            </text>
            <text x={i * (bar + 10) + 5 + bar / 2} y={height - 28 - h} textAnchor="middle" fontSize={10} fill="currentColor">
              {typeof value === "number" ? `${value}${unit}` : "—"}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function LineChart({ points, height = 160, unit = "" }: { points: Point[]; height?: number; unit?: string }) {
  const known = points.filter((p) => typeof p.value === "number" && Number.isFinite(p.value));
  if (known.length < 2) return <p className="text-sm text-muted">محتاج نقطتين على الأقل عشان أرسم خط.</p>;
  const max = Math.max(...known.map((p) => p.value as number), 1);
  const width = Math.max(260, points.length * 48);
  const step = width / Math.max(points.length - 1, 1);
  const coords = points.map((point, i) => {
    const value = typeof point.value === "number" && Number.isFinite(point.value) ? point.value : 0;
    return { x: i * step, y: height - 24 - Math.round((value / max) * (height - 40)), point };
  });
  return (
    <svg width={width} height={height} role="img">
      <polyline
        fill="none"
        stroke="var(--primary)"
        strokeWidth={2}
        points={coords.map((c) => `${c.x},${c.y}`).join(" ")}
      />
      {coords.map((c, i) => (
        <g key={`${c.point.label}-${i}`}>
          <circle cx={c.x} cy={c.y} r={3} fill="var(--primary)" />
          <text x={c.x} y={height - 8} textAnchor="middle" fontSize={10} fill="var(--muted-foreground)">{c.point.label}</text>
          <text x={c.x} y={c.y - 6} textAnchor="middle" fontSize={10} fill="currentColor">
            {typeof c.point.value === "number" ? `${c.point.value}${unit}` : "—"}
          </text>
        </g>
      ))}
    </svg>
  );
}
