// أي حقل في الفورم بيروح لأنهي عمود في القاعدة.
//
// العيب اللي الملف ده بيقفله: القيد `store_products_sale_not_above_price` بيقول
// `sale_price <= price` — يعني في قاموس القاعدة **`price` هو السعر الأصلي (قبل الخصم)**،
// و**`sale_price` هو اللي بيتباع بيه** (وده اللي `shownPrice` بيعرضه للعميل).
//
// والفورم كان بيكتب «السعر» → `price` و«قبل الخصم» → `salePrice`. التاجر كان بيكتب ٢١٦ و٢٤٠ صح
// في المعنى، والفورم بيحفظهم بالعكس — فالقاعدة بترفض بـ`400 store_products_sale_not_above_price`
// و**مفيش منتج بسعر وعرض على المنصة**.
//
// الحل: التحويل في دالة واحدة مسمّاة بمعنى القاعدة، فمستحيل تتقرا بالعكس.
export type PriceColumns = { price: number | null; salePrice: number | null };

/**
 * `selling` = السعر اللي المنتج بيتباع بيه (اللي العميل بيدفعه).
 * `list` = السعر قبل الخصم (اللي بيتشطب).
 *
 * بترجّع أسماء الحقول اللي الـAPI بيستقبلها: `price` = الأصلي، `salePrice` = البيع.
 * لو مفيش خصم، `salePrice` بيفضل `null` والسعر بيتباع من `price` زي ما هو.
 */
export function priceColumns(input: { selling: number | null; list: number | null }): PriceColumns {
  const selling = typeof input.selling === "number" && Number.isFinite(input.selling) ? input.selling : null;
  const list = typeof input.list === "number" && Number.isFinite(input.list) ? input.list : null;
  // خصم بيزوّد السعر مش خصم. القاعدة بترفضها بـ`store_products_sale_not_above_price` — اسم قيد
  // مش جملة للتاجر، فبنرفضها هنا بجملة مفهومة قبل ما الطلب يروح.
  if (selling !== null && list !== null && selling > list) {
    throw new Error("السعر اللي بيتباع بيه أكبر من السعر قبل الخصم — الخصم بيقلّل السعر مش بيزوّده. ظبّط الرقمين.");
  }
  // بيع من غير «قبل الخصم» = مفيش خصم: السعر الأصلي هو نفسه سعر البيع، والقيد بيعدّي.
  if (list === null) return { price: selling, salePrice: null };
  return { price: list, salePrice: selling };
}

/**
 * العكس: من الصف المحفوظ لخانتين الفورم.
 *
 * العيب اللي بيقفله: الحفظ بقى بيحط السعر في عموده الصح، والـprefill فضل على المابنج القديم — فتاجر
 * يفتح منتج عليه خصم ويدوس «احفظ» من غير ما يلمس حاجة، القيمتين يتقلبوا. الخانتين لازم يتقروا بنفس
 * المابنج اللي بيتكتبوا بيه.
 */
export function priceFields(row: { price?: number | null; salePrice?: number | null }): { selling: string; list: string } {
  const text = (value: number | null | undefined): string => (typeof value === "number" && Number.isFinite(value) ? String(value) : "");
  const selling = typeof row.salePrice === "number" && Number.isFinite(row.salePrice) ? row.salePrice : row.price ?? null;
  // مفيش `sale_price` = مفيش خصم: الخانة التانية فاضية، مش نفس السعر مكتوب مرتين.
  const list = typeof row.salePrice === "number" && Number.isFinite(row.salePrice) ? row.price ?? null : null;
  return { selling: text(selling), list: text(list) };
}
