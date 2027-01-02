// شكل جسم طلب السلة: المفاتيح المقبولة، وكود الكمبيون بأي من اسميه.
//
// العطل المقيس: `couponCode: "SAVE10"` على `POST /api/store/cart-order` رجّع `200 ok:true` و`discount: 0`
// — الكود الصح اتجاهل في سكوت، والعميل دفع 414 بدل 379. السكوت هو العيب: حقل مش مفهوم لازم يتقال،
// مش يتبلع.
//
// والقايمة دي **جرد** لما الشاشة بتبعته فعلًا في `components/store/cart-client.tsx` (الحفظ والاسترجاع)
// زائد `email` اللي المسار بيقبله. أي مفتاح برّاها = 400، وده اللي بيمنع حقل تاني يتبلع بصمت.
export const CART_ORDER_KEYS = [
  "slug",
  "items",
  "governorate",
  "name",
  "phone",
  "address",
  "email",
  "preview",
  "recover",
  // توكن السلة اللي المتصفح عمله مرة واحدة — بيه بنعرف أي صف `store_carts` اتحوّل لأوردر.
  "cartToken",
  "coupon",
  "couponCode",
] as const;

export type CartOrderShape = {
  /** مفاتيح مش في القايمة — أول واحد بيتقال للمستخدم. */
  unknownKeys: string[];
  /** الكود اللي هيتحسب، من أي من الاسمين. */
  coupon: string;
  /** اتبعت الاسمين بقيمتين مختلفتين — تخمين أيهم الصح غلط. */
  couponConflict: boolean;
};

export function checkCartOrderBody(body: Record<string, unknown>): CartOrderShape {
  const allowed = new Set<string>(CART_ORDER_KEYS);
  const unknownKeys = Object.keys(body ?? {}).filter((key) => !allowed.has(key));
  const first = typeof body?.coupon === "string" ? body.coupon.trim() : "";
  const second = typeof body?.couponCode === "string" ? body.couponCode.trim() : "";
  const couponConflict = Boolean(first && second && first.toUpperCase() !== second.toUpperCase());
  return { unknownKeys, coupon: first || second, couponConflict };
}
