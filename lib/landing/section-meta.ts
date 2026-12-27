// What every section of the page is called, where it belongs in the library, and what it ships with.
//
// This file imports nothing on purpose. The editor's browser bundle reads it to draw the library, and
// the renderer reads it to know the page's sections — so the names live in one place without the
// browser pulling the page builder in behind them. `SECTION_KEYS`, `SECTION_CATALOG` and the renderer
// all come from here.

export const SECTION_META_KEYS = ["hero", "offer", "products", "productList", "featured", "categories", "video", "image", "slider", "features", "html", "text", "box", "specs", "proof", "trust", "order", "faq", "upsell", "compare", "policy"] as const;

export type SectionKey = (typeof SECTION_META_KEYS)[number];

/** The four shelves of the library, in the editor's own words. */
// The four shelves carry the reference editor's own names, read from its live library: نص ·
// الصور والميديا · التجارة الالكترونية · عناصر أخرى. A merchant who learned one editor reads the
// other without translating in his head.
export const SECTION_META_GROUPS: Array<{ key: "texts" | "images" | "commerce" | "other"; label: string }> = [
  { key: "texts", label: "نص" },
  { key: "images", label: "الصور والميديا" },
  { key: "commerce", label: "التجارة الالكترونية" },
  { key: "other", label: "عناصر أخرى" },
];

export type SectionGroup = "texts" | "images" | "commerce" | "other";

export type SectionMeta = {
  key: SectionKey;
  label: string;
  group: SectionGroup;
  icon: string;
  /**
   * How this section stands against the reference editor's library, as measured on their live
   * editor: `match` is the same section under their own name, `partial` covers part of one of theirs,
   * and `extra` is a section they do not have at all. It decides the name and the small badge on the
   * card, so a merchant is never told he has a product grid he does not have.
   */
  reference: "match" | "partial" | "extra";
  /**
   * The settings this section ships with, in the schema's own keys. A section with no control of its
   * own carries an empty object rather than a borrowed one: the settings that shape it are the
   * merchant's text fields, and pretending otherwise would put a dead control on the card.
   */
  defaults: Record<string, string | number | boolean | string[]>;
};

export const SECTION_META: SectionMeta[] = [
  {
    key: "hero",
    label: "أول شاشة",
    group: "images",
    reference: "partial",
    icon: "🖼",
    defaults: { hero: "full", gallery: "thumbs", heroImage: 0, heroAlign: "right", showRating: true, showWasPrice: true, showTrustLine: true, showCountdown: true, showStock: true, offerEndsAt: "" },
  },
  {
    key: "offer",
    label: "العرض والسعر",
    group: "commerce",
    reference: "partial",
    icon: "🏷",
    defaults: { showStock: true, showCountdown: true, showBadge: true },
  },
  {
    key: "products",
    label: "شبكة المنتجات",
    group: "commerce",
    icon: "▦",
    reference: "match",
    defaults: { productsTitle: "" },
  },
  {
    key: "productList",
    label: "قائمة المنتجات",
    group: "commerce",
    icon: "☰",
    reference: "match",
    defaults: { productsTitle: "" },
  },
  {
    key: "featured",
    label: "المنتجات المميزة",
    group: "commerce",
    icon: "★",
    reference: "match",
    defaults: { productsTitle: "" },
  },
  {
    key: "categories",
    label: "الفئات",
    group: "commerce",
    icon: "🗂",
    reference: "match",
    defaults: { categoriesText: "" },
  },
  {
    key: "video",
    label: "فيديو المنتج",
    group: "images",
    reference: "extra",
    icon: "🎬",
    defaults: { video: "", videoPoster: "" },
  },
  {
    key: "slider",
    label: "سلايدر",
    group: "images",
    icon: "🎞",
    reference: "match",
    defaults: { sliderUrls: "", sliderCaptions: "" },
  },
  {
    key: "image",
    label: "صورة",
    group: "images",
    icon: "🖼",
    reference: "match",
    defaults: { imageUrl: "", imageAlt: "", imageCaption: "" },
  },
  {
    key: "features",
    label: "المميزات",
    group: "texts",
    reference: "partial",
    icon: "✦",
    defaults: { featuresColumns: 2, cta: "sticky" },
  },
  {
    key: "html",
    label: "كود HTML",
    group: "other",
    icon: "</>",
    reference: "match",
    defaults: { htmlCode: "" },
  },
  {
    key: "text",
    label: "نص متقدم",
    group: "texts",
    icon: "✍",
    reference: "match",
    defaults: { textTitle: "", textBody: "" },
  },
  { key: "box", label: "إيه اللي في العلبة", group: "texts", reference: "partial", icon: "📦", defaults: {} },
  { key: "specs", label: "المواصفات", group: "texts", reference: "partial", icon: "📋", defaults: {} },
  {
    key: "proof",
    label: "الدليل والتقييمات",
    group: "texts",
    reference: "extra",
    icon: "⭐",
    defaults: { proof: "rating", showRating: true },
  },
  { key: "trust", label: "الضمان والثقة", group: "texts", reference: "extra", icon: "🛡", defaults: {} },
  {
    key: "order",
    label: "فورم الطلب",
    group: "commerce",
    reference: "extra",
    icon: "🛒",
    defaults: { checkout: "one", askAddress: true },
  },
  { key: "faq", label: "الأسئلة الشائعة", group: "texts", reference: "match", icon: "❓", defaults: { faq: "accordion" } },
  {
    key: "upsell",
    label: "ترقية وعرض إضافي",
    group: "commerce",
    reference: "extra",
    icon: "➕",
    defaults: { upsellName: "", upsellPrice: "", upsellHref: "" },
  },
  {
    key: "compare",
    label: "مقارنة الباقات",
    group: "commerce",
    reference: "extra",
    icon: "⚖",
    defaults: { compareColumn: "unit", showSinglePiece: true },
  },
  { key: "policy", label: "الشحن والسياسات", group: "texts", reference: "extra", icon: "📄", defaults: { policy: "accordion" } },
];

export const SECTION_META_MAP: Record<string, SectionMeta> = Object.fromEntries(SECTION_META.map((entry) => [entry.key, entry]));

/** One section's row, or nothing when the key is not a section the page can render. */
export function sectionMeta(key: string): SectionMeta | undefined {
  return SECTION_META_MAP[key];
}

/** True when the list of keys and the rows agree in both directions. */
export function sectionMetaInSync(): boolean {
  const fromKeys = [...SECTION_META_KEYS].sort().join("|");
  const fromRows = SECTION_META.map((entry) => entry.key).sort().join("|");
  return fromKeys === fromRows && new Set(SECTION_META.map((entry) => entry.key)).size === SECTION_META.length;
}
