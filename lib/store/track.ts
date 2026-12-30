// «تتبع الطلب»: a customer who lost her thank-you link types her order number and her phone and sees
// where the order stands.
//
// The order number is the first eight characters of the order's id, which is what the thank-you page
// already shows her (`#3f96e36f`), so nothing new has to be invented or remembered. Both the number and
// the phone must match: one of them alone would let anyone who knows a phone number read a stranger's
// order. Nothing here guesses — an order whose status the dashboard does not recognise says so.
export type TrackedOrder = {
  id: string;
  status: string;
  created_at: string;
  total: number | null;
  bundle: string | null;
  governorate: string | null;
};

const LABELS: Record<string, string> = {
  new: "اتسجل — مستني تأكيد بالتليفون",
  pending: "مستني تأكيد",
  confirmed: "اتأكد — جاهز للشحن",
  shipped: "اتشحن — في الطريق ليكي",
  out_for_delivery: "مع المندوب",
  delivered: "اتسلّم",
  cancelled: "ملغي",
  canceled: "ملغي",
  returned: "مرتجع",
  shipment_returned: "مرتجع",
};

export function orderStatusLabel(status: string | null | undefined): string {
  const key = (status ?? "").trim().toLowerCase();
  return LABELS[key] ?? "قيد المتابعة — كلّمينا لو محتاجة تفاصيل";
}

/** The merchant and her customers both type Arabic-Indic digits; a number read as empty is a lost order. */
export function latinDigits(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

/** Digits only, with the country code stripped back to the national form the store writes. */
export function normalizePhone(value: string | null | undefined): string {
  const digits = latinDigits(value).replace(/[^0-9]/g, "");
  if (!digits) return "";
  const national = digits.startsWith("0020") ? digits.slice(4) : digits.startsWith("20") && digits.length > 10 ? digits.slice(2) : digits;
  return national ? `0${national.replace(/^0+/, "")}` : "";
}

/** Every spelling the same phone may be stored as, so a row written by an older form still matches. */
export function phoneCandidates(value: string | null | undefined): string[] {
  const national = normalizePhone(value);
  if (!national) return [];
  const bare = national.replace(/^0/, "");
  return [national, bare, `+20${bare}`, `20${bare}`];
}

/** The order number as the customer reads it: `#3F96E36F`, `3f96e36f`, or the whole id. */
export function normalizeOrderNumber(value: string | null | undefined): string {
  return latinDigits(value).replace(/[^0-9a-zA-Z]/g, "").toLowerCase();
}

export function matchOrder<T extends { id: string }>(orders: T[], number: string): T | null {
  const wanted = normalizeOrderNumber(number);
  if (wanted.length < 4) return null;
  return orders.find((order) => order.id.toLowerCase().replace(/-/g, "").startsWith(wanted)) ?? null;
}
