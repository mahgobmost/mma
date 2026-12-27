// One place for what an order status is called and what colour it carries — and that place is the
// desk's own vocabulary (`lib/orders/parity.ts`), so a screen cannot call the same state by a
// different name or paint it a different colour than the orders table does.
import { ORDER_STATES, orderStateOf } from "./parity";

export type StatusDef = { key: string; label: string; tone: string };

export const STATUSES: StatusDef[] = ORDER_STATES.map((state) => ({ key: state.key, label: state.label, tone: state.tone }));

/** Rows written before the vocabulary was settled say `canceled`; they are the same state. */
export function normalizeKey(key: string): string {
  return key === "canceled" ? "cancelled" : key;
}

export function statusOf(key: string): { label: string; tone: string } {
  const state = orderStateOf(key);
  return { label: state.label, tone: state.tone };
}

export function money(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  return `${value.toLocaleString("en-US")} ج.م`;
}
