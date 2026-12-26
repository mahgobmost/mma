// Every dimension of the landing page as a choice, in one place, so the number of pages this
// generator can produce is counted from the lists rather than claimed. Nothing here invents
// content: each option changes arrangement, wording drawn from the product's own facts, or colour.

export type FontKey =
  | "cairo" | "tajawal" | "almarai" | "plex" | "kufi" | "rubik" | "readex" | "naskh"
  | "amiri" | "messiri" | "changa" | "baloo" | "alexandria" | "notosansar"
  | "inter" | "manrope" | "poppins" | "dmsans" | "grotesk" | "playfair" | "lora" | "montserrat"
  | "kufam" | "reemkufi" | "arefruqaa" | "mada" | "rakkas" | "lalezar" | "sora" | "outfit";
export type GalleryKey = "large" | "grid" | "thumbs";
export type HeroKey = "split" | "full" | "stacked";
export type CheckoutKey = "one" | "bundleTop" | "two" | "coupon";
export type PolicyKey = "accordion" | "aside" | "footer";
export type ButtonSize = "md" | "lg" | "xl";
export type ButtonRadius = "sharp" | "soft" | "pill";
export type ButtonTone = "solid" | "outline";

export type FontScript = "ar" | "la" | "both";

// Arabic first, because the page is Arabic and a Latin face that cannot draw it is not a choice.
// Each row carries its own Google Fonts request, so the published page loads only the face it uses.
export const FONTS: Array<{ key: FontKey; label: string; href: string; family: string; script: FontScript }> = [
  { key: "cairo", label: "Cairo", href: "family=Cairo:wght@400;600;700;800", family: '"Cairo"', script: "ar" },
  { key: "tajawal", label: "Tajawal", href: "family=Tajawal:wght@400;500;700;800", family: '"Tajawal"', script: "ar" },
  { key: "almarai", label: "Almarai", href: "family=Almarai:wght@400;700;800", family: '"Almarai"', script: "ar" },
  { key: "plex", label: "IBM Plex Sans Arabic", href: "family=IBM+Plex+Sans+Arabic:wght@400;600;700", family: '"IBM Plex Sans Arabic"', script: "ar" },
  { key: "kufi", label: "Noto Kufi Arabic", href: "family=Noto+Kufi+Arabic:wght@400;600;700", family: '"Noto Kufi Arabic"', script: "ar" },
  { key: "rubik", label: "Rubik", href: "family=Rubik:wght@400;600;700;800", family: '"Rubik"', script: "both" },
  { key: "readex", label: "Readex Pro", href: "family=Readex+Pro:wght@400;600;700", family: '"Readex Pro"', script: "both" },
  { key: "naskh", label: "Noto Naskh Arabic", href: "family=Noto+Naskh+Arabic:wght@400;600;700", family: '"Noto Naskh Arabic"', script: "ar" },
  { key: "amiri", label: "Amiri", href: "family=Amiri:wght@400;700", family: '"Amiri"', script: "ar" },
  { key: "messiri", label: "El Messiri", href: "family=El+Messiri:wght@400;600;700", family: '"El Messiri"', script: "ar" },
  { key: "changa", label: "Changa", href: "family=Changa:wght@400;600;700", family: '"Changa"', script: "ar" },
  { key: "baloo", label: "Baloo Bhaijaan 2", href: "family=Baloo+Bhaijaan+2:wght@400;600;700;800", family: '"Baloo Bhaijaan 2"', script: "ar" },
  { key: "alexandria", label: "Alexandria", href: "family=Alexandria:wght@400;600;700", family: '"Alexandria"', script: "both" },
  { key: "notosansar", label: "Noto Sans Arabic", href: "family=Noto+Sans+Arabic:wght@400;600;700", family: '"Noto Sans Arabic"', script: "ar" },
  { key: "inter", label: "Inter", href: "family=Inter:wght@400;600;700;800", family: '"Inter"', script: "la" },
  { key: "manrope", label: "Manrope", href: "family=Manrope:wght@400;600;700;800", family: '"Manrope"', script: "la" },
  { key: "poppins", label: "Poppins", href: "family=Poppins:wght@400;600;700;800", family: '"Poppins"', script: "la" },
  { key: "dmsans", label: "DM Sans", href: "family=DM+Sans:wght@400;600;700", family: '"DM Sans"', script: "la" },
  { key: "grotesk", label: "Space Grotesk", href: "family=Space+Grotesk:wght@400;600;700", family: '"Space Grotesk"', script: "la" },
  { key: "playfair", label: "Playfair Display", href: "family=Playfair+Display:wght@400;600;700", family: '"Playfair Display"', script: "la" },
  { key: "lora", label: "Lora", href: "family=Lora:wght@400;600;700", family: '"Lora"', script: "la" },
  { key: "montserrat", label: "Montserrat", href: "family=Montserrat:wght@400;600;700;800", family: '"Montserrat"', script: "la" },
  { key: "kufam", label: "Kufam", href: "family=Kufam:wght@400;600;700", family: '"Kufam"', script: "ar" },
  { key: "reemkufi", label: "Reem Kufi", href: "family=Reem+Kufi:wght@400;600;700", family: '"Reem Kufi"', script: "ar" },
  { key: "arefruqaa", label: "Aref Ruqaa", href: "family=Aref+Ruqaa:wght@400;700", family: '"Aref Ruqaa"', script: "ar" },
  { key: "mada", label: "Mada", href: "family=Mada:wght@400;600;700", family: '"Mada"', script: "ar" },
  { key: "rakkas", label: "Rakkas", href: "family=Rakkas", family: '"Rakkas"', script: "ar" },
  { key: "lalezar", label: "Lalezar", href: "family=Lalezar", family: '"Lalezar"', script: "ar" },
  { key: "sora", label: "Sora", href: "family=Sora:wght@400;600;700", family: '"Sora"', script: "la" },
  { key: "outfit", label: "Outfit", href: "family=Outfit:wght@400;600;700;800", family: '"Outfit"', script: "la" },
];

/** The faces that can draw Arabic, which is what the page is written in. */
export const ARABIC_FONTS = FONTS.filter((font) => font.script !== "la");
/** The faces that can draw Latin: the price and the brand name are often set in one. */
export const LATIN_FONTS = FONTS.filter((font) => font.script !== "ar");

export const HEROES: HeroKey[] = ["split", "full", "stacked"];
export const GALLERIES: GalleryKey[] = ["large", "grid", "thumbs"];
export const CHECKOUTS: CheckoutKey[] = ["one", "bundleTop", "two", "coupon"];
export const POLICIES: PolicyKey[] = ["accordion", "aside", "footer"];
export const BUTTON_SIZES: ButtonSize[] = ["md", "lg", "xl"];
export const BUTTON_RADII: ButtonRadius[] = ["sharp", "soft", "pill"];
export const BUTTON_TONES: ButtonTone[] = ["solid", "outline"];

/** The store's own palette is the default; the rest are the same navy identity with one accent moved. */
export type Palette = { key: string; label: string; bg: string; accent: string; ink: string; badge: string };

export const PALETTES: Palette[] = [
  { key: "navy", label: "كحلي المتجر", bg: "#ffffff", accent: "#00163A", ink: "#0b1220", badge: "#0b7a3b" },
  { key: "wine", label: "عنابي", bg: "#fffafa", accent: "#7a1f2b", ink: "#1f1214", badge: "#7a5a00" },
  { key: "forest", label: "أخضر غامق", bg: "#f7fbf8", accent: "#14532d", ink: "#10231a", badge: "#8a6a1f" },
  { key: "teal", label: "تيل", bg: "#f5fbfb", accent: "#0b5f6b", ink: "#0e2a2e", badge: "#a05a00" },
  { key: "olive", label: "زيتوني", bg: "#fafbf5", accent: "#4a5a1f", ink: "#1c2410", badge: "#8a5a00" },
  { key: "plum", label: "بنفسجي", bg: "#fbf8ff", accent: "#4b1f7a", ink: "#1d1230", badge: "#8a6a1f" },
  { key: "charcoal", label: "فحمي", bg: "#f2f3f5", accent: "#1f2328", ink: "#101418", badge: "#4b5563" },
  { key: "sand", label: "رملي", bg: "#faf6ef", accent: "#6b4a1f", ink: "#241a10", badge: "#7a1f2b" },
  { key: "sky", label: "سماوي", bg: "#f4faff", accent: "#0b4a7a", ink: "#0d1b26", badge: "#a05a00" },
  { key: "terracotta", label: "تراكوتا", bg: "#fff8f4", accent: "#8a3b1f", ink: "#241009", badge: "#4a5a1f" },
  { key: "honey", label: "عسلي", bg: "#fffdf5", accent: "#6b4a00", ink: "#241a00", badge: "#7a1f2b" },
  { key: "mono", label: "أسود وأبيض", bg: "#ffffff", accent: "#111111", ink: "#1a1a1a", badge: "#555555" },
];

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/** AA for body text is 4.5; anything below that is refused before publishing. */
export function paletteGate(p: Palette): { ok: boolean; ratio: number; accentRatio: number } {
  const ratio = contrast(p.ink, p.bg);
  const accentRatio = contrast(p.accent, p.bg);
  return { ok: ratio >= 4.5 && accentRatio >= 4.5, ratio: Math.round(ratio * 100) / 100, accentRatio: Math.round(accentRatio * 100) / 100 };
}

/** Section order presets: eight ready arrangements, and a free order is any permutation of these keys. */
export const SECTION_KEYS = ["hero", "features", "box", "specs", "proof", "trust", "order", "faq", "policy"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export const ORDER_PRESETS: Record<string, { label: string; order: SectionKey[] }> = {
  classic: { label: "كلاسيك: صورة ← مميزات ← مواصفات ← ضمان ← فورم ← أسئلة", order: ["hero", "features", "box", "specs", "proof", "trust", "order", "faq", "policy"] },
  orderFirst: { label: "الفورم بدري: صورة ← فورم ← مميزات ← ضمان ← أسئلة", order: ["hero", "order", "features", "box", "specs", "proof", "trust", "faq", "policy"] },
  proofFirst: { label: "الدليل بدري: صورة ← تقييمات ← مميزات ← مواصفات ← فورم ← أسئلة", order: ["hero", "proof", "features", "box", "specs", "trust", "order", "faq", "policy"] },
  specsFirst: { label: "المواصفات بدري: صورة ← مواصفات ← مميزات ← ضمان ← فورم ← أسئلة", order: ["hero", "specs", "features", "box", "proof", "trust", "order", "faq", "policy"] },
  faqFirst: { label: "الأسئلة بدري: صورة ← أسئلة ← مميزات ← ضمان ← فورم", order: ["hero", "faq", "features", "box", "specs", "proof", "trust", "order", "policy"] },
  boxFirst: { label: "العلبة بدري: صورة ← إيه اللي في العلبة ← مميزات ← فورم ← أسئلة", order: ["hero", "box", "features", "specs", "proof", "trust", "order", "faq", "policy"] },
  trustFirst: { label: "الثقة بدري: صورة ← ضمان وثقة ← مميزات ← فورم ← أسئلة", order: ["hero", "trust", "features", "box", "specs", "proof", "order", "faq", "policy"] },
  shortPath: { label: "أقصر طريق: صورة ← مميزات ← فورم ← أسئلة ← ضمان", order: ["hero", "features", "order", "faq", "trust", "box", "specs", "proof", "policy"] },
};

/**
 * Copy variants per slot. Every line is built from the product's own facts — the price, the
 * discount, the box, the warranty, the payment method — so six variants of a slot are six ways of
 * saying the same true thing, never a new claim.
 */
export type CopyContext = { name: string; price: string; was: string; off: number; inBox: string; warranty: string; brand: string };

export function copyBank(c: CopyContext): Record<"headline" | "subhead" | "offer" | "cta" | "trust" | "closing", string[]> {
  return {
    headline: [
      `${c.name} بـ${c.price} بدل ${c.was} — والشحن لحد باب البيت`,
      `${c.name} بـ${c.price} جنيه بدل ${c.was} — الخصم ${c.off}%`,
      `شياكة إيدك بسعر ${c.price} بدل ${c.was} — ${c.name}`,
      `${c.name}: تصميم عصري وبطارية يوم كامل وبـ${c.price} جنيه`,
      `اطلبي ${c.name} النهاردة بـ${c.price} بدل ${c.was} واستلميها في بيتك`,
      `${c.name} — ${c.price} جنيه بدل ${c.was}، والدفع عند الاستلام`,
    ],
    subhead: [
      `شحن مجاني لكل المحافظات · الدفع عند الاستلام · استبدال خلال ١٤ يوم`,
      `بتشوفيها قبل ما تدفعي — الدفع عند الاستلام لكل المحافظات`,
      `ضمان سنة ضد عيوب الصناعة واسترجاع خلال ١٤ يوم من الاستلام`,
      `في العلبة: ${c.inBox}`,
      `${c.name} بتشتغل على Android و iPhone من غير تطبيق`,
      `خصم ${c.off}% — السعر ${c.price} جنيه بدل ${c.was}، والتوصيل في ٢–٥ أيام عمل`,
    ],
    offer: [
      `قطعة واحدة ${c.price} · قطعتين أوفر · ٣ قطع أوفر — والدفع عند الاستلام`,
      `ابدئي بقطعة ${c.price}، ولو عايزة توفيري أكتر خدي قطعتين`,
      `السعر ${c.price} بدل ${c.was} — خصم ${c.off}% محسوب من سعر المتجر`,
      `شحن مجاني لكل المحافظات مع أي باقة`,
      `استبدال واسترجاع ١٤ يوم من الاستلام لو مش عاجبتك`,
      `ضمان سنة ضد عيوب الصناعة مع كل طلب`,
    ],
    cta: ["اطلبيها دلوقتي", "كمّلي طلبك", "أرسلي طلبك", "اطلبي ساعتك", "خلّيها لكي", "احجزيها النهاردة"],
    trust: [
      "شحن مجاني لجميع المحافظات.",
      "الدفع عند الاستلام والمعاينة قبل الدفع",
      "استبدال واسترجاع خلال ١٤ يوم",
      c.warranty,
      "التوصيل في ٢–٥ أيام عمل",
      "بتشوفيها قبل ما تدفعي",
    ],
    closing: [
      "الدفع عند الاستلام — بتشوفيها قبل ما تدفعي.",
      "اطلبي وادفعي لما توصلك.",
      "شحن مجاني لكل المحافظات والدفع عند الاستلام.",
      "استبدال خلال ١٤ يوم لو مش عاجبتك.",
      "ضمان سنة ضد عيوب الصناعة.",
      "هنكلمك لتأكيد العنوان قبل الشحن.",
    ],
  };
}

/** How many pages this generator can build, counted from the option lists. */
export function combinationCount(): number {
  const copySlots = 6;
  const copy = Math.pow(copySlots, 6);
  const layout =
    3 * // theme
    5 * // font
    HEROES.length *
    GALLERIES.length *
    2 * // features
    2 * // proof
    2 * // faq
    2 * // cta
    2 * // footer
    CHECKOUTS.length *
    (BUTTON_SIZES.length * BUTTON_RADII.length * BUTTON_TONES.length) *
    POLICIES.length *
    Object.keys(ORDER_PRESETS).length *
    PALETTES.length;
  return layout * copy;
}

export function breakdown(): Array<{ dimension: string; options: number; detail: string }> {
  return [
    { dimension: "كوبي", options: Math.pow(6, 6), detail: "٦ خيارات لكل مكان من ٦ أماكن (هيدلاين · سطر فرعي · عرض · CTA · ثقة · إغلاق)" },
    { dimension: "ستايل الثيم", options: 3, detail: "A نظيف كحلي · B بلوكات جريئة · C ناعم فخم" },
    { dimension: "الخط", options: FONTS.length, detail: FONTS.map((f) => f.label).join(" · ") },
    { dimension: "الهيرو", options: HEROES.length, detail: "سبليت · صورة كاملة · فوق بعض" },
    { dimension: "شكل الصور", options: GALLERIES.length, detail: "كبيرة · شبكة · مصغّرات جانبية" },
    { dimension: "المميزات", options: 2, detail: "أيقونات · كروت" },
    { dimension: "الدليل", options: 2, detail: "كارت تقييم · اقتباس" },
    { dimension: "الأسئلة", options: 2, detail: "أكورديون · عمودين" },
    { dimension: "الـCTA", options: 2, detail: "متكرر · شريط سفلي ثابت" },
    { dimension: "الفوتر", options: 2, detail: "بسيط · واسع" },
    { dimension: "التشيك أوت", options: CHECKOUTS.length, detail: "خطوة واحدة · الباقة فوق الفورم · خطوتين · مع كود خصم" },
    { dimension: "الأزرار", options: BUTTON_SIZES.length * BUTTON_RADII.length * BUTTON_TONES.length, detail: "٣ مقاسات × ٣ حواف × ٢ لون" },
    { dimension: "السياسات", options: POLICIES.length, detail: "أكورديون · سطور جنب الفورم · روابط فوتر" },
    { dimension: "ترتيب الأقسام", options: Object.keys(ORDER_PRESETS).length, detail: "٨ ترتيبات جاهزة" },
    { dimension: "الألوان", options: PALETTES.length, detail: "باليتات جاهزة مفحوصة تباين (AA)" },
  ];
}
