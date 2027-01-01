// الأعمدة اللي تقرير الأرباح بيقراها من `landing_orders` — في مكان واحد، لأن اسم العمود الغلط بيسقّط
// التقرير كله برد 400 (`column landing_orders.cod_fee does not exist`) ومحدش يعرف ليه.
//
// العمولة اللي المتجر بيدفعها على التحصيل اسمها على الجدول **`fee`** (COMMENT ON COLUMN في 0199:
// «رسوم التحصيل… وNULL معناها إن الاستخراج مش متسق — مش صفر»). الاسم `cod_fee` هو اسم الشاشة،
// وبييجي من الـalias، مش من الجدول.
export const COLLECTION_FEE_COLUMN = "fee";
export const COLLECTION_FEE_ALIAS = "cod_fee";

const BASE = ["id", "status", "payment_status", "total", "cod_collected", "shipping"] as const;

/** `shipping_cost` اتضاف في 0336؛ الكود بيجرّبها ويرجع للأساسي لو القاعدة لسه ماطبّقتاهاش. */
export function orderColumns(hasShippingCost: boolean): string {
  const columns: string[] = [...BASE, `${COLLECTION_FEE_ALIAS}:${COLLECTION_FEE_COLUMN}`, "created_at"];
  if (hasShippingCost) columns.push("shipping_cost");
  return columns.join(",");
}
