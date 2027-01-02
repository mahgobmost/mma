// بيانات منظّمة لصفحة المنتج: نفس اللي الزائر بيقراه، مكتوب للآلة.
//
// القاعدتين اللي الملف ده بيحرسهم:
// 1) **الحقل الغايب بيتشال، مايتكتبش فاضي.** `"image": []` و`"telephone": ""` بيانات غلط في نظر محرك
//    البحث: بيقراها كأن الصفحة بتقول «مفيش صورة»، بدل ما يقول «مفيش حقل».
// 2) **مفيش رقم مخترع.** التقييم مايتكتبش غير لما يبقى فيه تقييمات حقيقية بعدّها، والتوفر بيتحسب من
//    نفس الكمية اللي الصفحة بتقول عليها — مش من رقم تاني جنبها.

export type ProductJsonLdInput = {
  name: string;
  url: string;
  images: string[];
  brand: string;
  price: number | null;
  /** كود العملة ISO (EGP)، مش رمزها المعروض. */
  currency: string;
  available: boolean;
  description?: string | null;
  sku?: string | null;
  rating?: { average: number | null; count: number } | null;
};

/** الحقل الفاضي مايتكتبش: `undefined` بيختفي من `JSON.stringify`. */
function when(value: string | null | undefined): string | undefined {
  const text = (value ?? "").trim();
  return text ? text : undefined;
}

/**
 * متوفر؟ نفس منطق الشارة على الصفحة: الخيارات المتتبَّعة لو موجودة، وإلا كمية المنتج، وإلا «بيتباع»
 * (منتج مش متتبَّع مش «خلص»).
 */
export function availableFor(stock: number | null | undefined, variants: Array<{ stock: number | null }>): boolean {
  const counted = variants.filter((variant) => typeof variant.stock === "number");
  if (counted.length) return counted.some((variant) => (variant.stock ?? 0) > 0);
  if (typeof stock === "number") return stock > 0;
  return true;
}

export function productJsonLd(input: ProductJsonLdInput): Record<string, unknown> {
  const url = when(input.url);
  const images = input.images.map((image) => image.trim()).filter(Boolean).slice(0, 4);
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
  };
  if (url) data.url = url;
  // مفيش صور = مفيش حقل. مصفوفة فاضية بتتقري «الصور فاضية» وهي مش كده، هي مش موجودة.
  if (images.length) data.image = images;
  const description = when(input.description);
  if (description) data.description = description;
  const sku = when(input.sku);
  if (sku) data.sku = sku;
  const brand = when(input.brand);
  if (brand) data.brand = { "@type": "Brand", name: brand };

  if (input.price !== null && Number.isFinite(input.price)) {
    data.offers = {
      "@type": "Offer",
      price: String(input.price),
      priceCurrency: input.currency,
      availability: input.available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      ...(url ? { url } : {}),
    };
  }

  // تقييم من غير تقييمات = تقييم مخترع. العدّ لازم يكون أكبر من صفر والمتوسط رقم حقيقي.
  if (input.rating && input.rating.count > 0 && typeof input.rating.average === "number" && Number.isFinite(input.rating.average)) {
    data.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: String(input.rating.average),
      reviewCount: String(input.rating.count),
    };
  }
  return data;
}
