// What a merchant is told when an order lands.
//
// The sentence is built here, from the order's own fields, so the feed, the browser notification and
// the Telegram message all say the same thing. Nothing is invented: a missing total says «مش مسجّل».
export type OrderAlertFacts = {
  name: string;
  governorate: string;
  total: number | null;
  bundle: string | null;
};

export function orderAlertTitle(order: OrderAlertFacts): string {
  return `أوردر جديد: ${order.name} — ${order.governorate}`;
}

export function orderAlertBody(order: OrderAlertFacts): string {
  const money = order.total === null ? "الإجمالي مش مسجّل" : `الإجمالي ${order.total.toLocaleString("ar-EG-u-nu-latn")} ج.م`;
  return [order.bundle ? `العرض: ${order.bundle}` : null, money].filter(Boolean).join(" · ");
}
