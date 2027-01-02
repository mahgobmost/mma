// ما بتقراه محركات البحث عن المتجر قبل ما تقرا الصورة.
//
// صفحة ستور من غير `ld+json` بتقول لجوجل: «ده نص فيه كلام كتير». الصفحة اللي فيها بيانات منظّمة بتقول:
// «ده متجر اسمه كذا، على العنوان ده، بيوصل لكذا، وده رقمه». الفرق مش تجميلي: نتيجة البحث بتطلع كارت
// فيه الاسم والعنوان بدل لينك أزرق، والكارت ده بياخد مساحة أكبر وبيتضغط أكتر.
//
// القواعد اللي الملف ده ماسكها:
//   * **مفيش اختراع.** كل حقل بيطلع من داتا المتجر نفسها؛ الحقل اللي مفيش له قيمة بيتشال، مايتكتبش فاضي
//     ولا بصفر ولا بنص من عندنا. متجر من غير رقم منشور مش بيطلع له `telephone`، ومش بيطلع رقم مخترع.
//   * **`Store` هنا بس.** `Product`/`Offer` بتاعة صفحة المنتج، وصاحبها بيكتبها. خلط الاتنين في بلوك واحد
//     بيخلّي جوجل يقرا الصفحة كمنتج وهي مش منتج.
//   * **النص بيتقفل.** أي قيمة بتيجي من التاجر ممكن تحتوي `</script>`؛ لو دخلت الخام كده بتقفل الوسم
//     وتقلب الصفحة. `jsonLdScript` بيهرّبها قبل ما تتكتب.
/** أصل الموقع: نفس القيمة اللي `app/s/metadata.ts` بتبني عليها اللينك المطلق. */
const baseUrl = (): string => (process.env.NEXT_PUBLIC_SITE_URL ?? "https://mma.mahgobmost.workers.dev").replace(/\/$/, "");

export type StoreStructuredInput = {
  /** اسم المتجر اللي الزائر بيشوفه. */
  brand: string;
  slug: string;
  /** الوصف اللي بيتكتب في نتيجة البحث؛ `null` = مفيش وصف مكتوب. */
  description: string | null;
  /** صور المتجر: اللوجو أو صورة الفتحة أو أول صورة منتج — أول واحدة موجودة هي الصورة. */
  images?: Array<string | null | undefined>;
  /** رقم المتجر المنشور. متجر من غير رقم = مفيش حقل. */
  telephone?: string | null;
  email?: string | null;
  /** عملة المتجر، لو التاجر سعّر بيها فعلًا. */
  currency?: string | null;
  /** المحافظات اللي المتجر بيوصل لها فعلًا — مفاتيح الشحن اللي التاجر كتبها. */
  areas?: string[] | null;
};

/** لينك مطلق: الصورة ممكن تكون `/uploads/x.jpg` أو `https://…` — والاتنين لازم يطلعوا مطلقين. */
export function absoluteUrl(base: string, url: string): string {
  const clean = url.trim();
  if (!clean) return "";
  if (/^https?:\/\//i.test(clean)) return clean;
  return `${base.replace(/\/$/, "")}${clean.startsWith("/") ? "" : "/"}${clean}`;
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/**
 * البلوك اللي بيتكتب في الصفحة.
 *
 * كل مفتاح هنا ليه مصدر في داتا المتجر. مفيش `priceRange` ولا `aggregateRating` ولا `review`: المتجر
 * مابيقولش سعر «من» كرقم في بيانات منظّمة لو مفيش منتجات مسعّرة، ومابيدّعيش تقييمات محدش كتبها.
 */
export function storeLdJson(input: StoreStructuredInput): Record<string, unknown> {
  const base = baseUrl();
  const url = `${base}/s/${encodeURIComponent(input.slug)}`;
  const brand = text(input.brand);

  const images = Array.from(
    new Set(
      (input.images ?? [])
        .map((image) => absoluteUrl(base, text(image)))
        .filter((image) => image.length > 0),
    ),
  );

  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Store",
    "@id": `${url}#store`,
    name: brand,
    url,
  };

  const description = text(input.description);
  if (description) data.description = description;
  if (images.length > 0) data.image = images;

  const telephone = text(input.telephone);
  if (telephone) data.telephone = telephone;
  const email = text(input.email);
  if (email) data.email = email;

  const currency = text(input.currency).toUpperCase();
  if (currency) data.currenciesAccepted = currency;

  const areas = Array.from(new Set((input.areas ?? []).map((area) => text(area)).filter(Boolean)));
  if (areas.length > 0) {
    data.areaServed = areas.map((name) => ({ "@type": "AdministrativeArea", name }));
  }

  return data;
}

/**
 * البلوك كما بيتكتب في HTML.
 *
 * `JSON.stringify` لوحده مش كفاية: `</script>` جوه نص التاجر بيقفل الوسم في المتصفح، والباقي بيتنفّذ
 * كـHTML. بنهرّب `<` (و`>` و`&` معاها للاطمئنان) في صيغة `\u003c` اللي JSON بيقراها زي ما هي.
 */
export function jsonLdScript(data: Record<string, unknown>): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}
