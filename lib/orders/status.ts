// One place for what an order status is called and what colour it carries.
export type StatusDef = { key: string; label: string; tone: string };

export const STATUSES: StatusDef[] = [
  { key: "new", label: "جديد", tone: "#0b63ce" },
  { key: "confirmed", label: "مؤكد", tone: "#7c3aed" },
  { key: "shipped", label: "اتشحن", tone: "#b45309" },
  { key: "delivered", label: "اتسلّم", tone: "#0a7a3d" },
  { key: "returned", label: "رجع", tone: "#b91c1c" },
  { key: "cancelled", label: "ملغي", tone: "#4b5563" },
];

/** Rows written before the vocabulary was settled say `canceled`; they are the same state. */
export function normalizeKey(key: string): string {
  return key === "canceled" ? "cancelled" : key;
}

export function statusOf(key: string): { label: string; tone: string } {
  const found = STATUSES.find((s) => s.key === normalizeKey(key));
  return found ? { label: found.label, tone: found.tone } : { label: key || "—", tone: "#4b5563" };
}

export function money(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  return `${value.toLocaleString("ar-EG")} ج.م`;
}
