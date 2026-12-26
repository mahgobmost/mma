// The paper that travels with the parcel.
//
// A courier takes a parcel against a number and a phone. Everything on this sheet is the order's own
// row — nothing is derived, and the amount to collect is the row's total, which the server computed
// when the order was placed. The reference we generate ourselves is marked as ours, because a number
// that looks like a courier's but is not would be the worst kind of wrong on a shipping label.
import { statusOf, money } from "./status";

export type WaybillOrder = {
  id: string;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  bundle: string | null;
  status: string;
  total: number | null;
  shipping: number | null;
  notes: string | null;
  waybill_no: string | null;
  courier: string | null;
  created_at?: string;
};

/** Our own reference for an order the courier has not numbered yet. Never shown as a courier number. */
export function internalReference(orderId: string, at: Date = new Date()): string {
  const stamp = `${at.getFullYear()}${String(at.getMonth() + 1).padStart(2, "0")}${String(at.getDate()).padStart(2, "0")}`;
  return `MM-${stamp}-${orderId.replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase()}`;
}

/** The label as plain text: what the desk copies into the courier's sheet or prints. */
export function waybillText(order: WaybillOrder): string {
  const lines = [
    `بوليصة — ${order.waybill_no ?? `${internalReference(order.id, order.created_at ? new Date(order.created_at) : new Date())} (رقم مرجعي من عندنا، مش رقم شركة الشحن)`}`,
    `كود الأوردر: ${order.id.slice(0, 8).toUpperCase()}`,
    `الاسم: ${order.name}`,
    `التليفون: ${order.phone}`,
    `المحافظة: ${order.governorate}`,
    `العنوان: ${order.address}`,
    `العرض: ${order.bundle || "—"}`,
    `المطلوب تحصيله: ${money(order.total)}`,
    `الشحن: ${order.shipping === null ? "مش مسجّل" : order.shipping === 0 ? "مجاني" : money(order.shipping)}`,
    `شركة الشحن: ${order.courier || "—"}`,
    `الحالة: ${statusOf(order.status).label}`,
  ];
  if (order.notes) lines.push(`ملاحظات: ${order.notes}`);
  return lines.join("\n");
}
