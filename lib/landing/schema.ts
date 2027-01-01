import { PAGE_TEXTS, PAGE_TEXT_GROUPS } from "./copy";
// One settings schema for the whole editor: every group, every option, its type, its values and its
// default live here. The panel renders from this list, the page reads the values, and a new option
// is one entry — nothing else changes.
import { CHECKOUTS, FONTS, GALLERIES, HEROES, ORDER_PRESETS, PALETTES, POLICIES, SECTION_KEYS } from "./options";
import { ACTIVITIES } from "./activities";

export type FieldType = "select" | "range" | "color" | "toggle" | "text" | "order" | "entity";

export type Field = {
  key: string;
  label: string;
  group: string;
  type: FieldType;
  options?: Array<{ value: string; label: string }>;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  value: string | number | boolean | string[];
  /** The table an `entity` field picks a row from. Its options are read for the merchant's workspace
   *  at the moment the panel opens — a list typed into this file would go stale in silence. */
  entity?: "store_products";
  /** A field whose value is a media URL: the editor gives it the uploader, the library and a URL box. */
  media?: "image" | "video";
  help?: string;
};

export const GROUPS: Array<{ key: string; label: string; note?: string }> = [
  { key: "preset", label: "بريست النشاط", note: "اختاري نشاطك يظبط الألوان والخط والترتيب والكوبي مرة واحدة — وبعدها أي تعديل بيدك بيكسب" },
  { key: "identity", label: "الهوية والستايل", note: "الثيم والخط والألوان" },
  { key: "colors", label: "الألوان", note: "باليت جاهز أو اختيار حر — أي تباين أقل من 4.5:1 يترفض" },
  { key: "hero", label: "الهيرو والصور", note: "شكل أول شاشة وشكل الجاليري" },
  { key: "text", label: "نصوص الصفحة", note: "كل كلمة ظاهرة على الصفحة من هنا — اكتبي براحتك، والمعاينة بتتغير فورًا. أي خانة تسيبيها فاضية بتفضل بنص الصفحة الأصلي" },
  { key: "content", label: "الكوبي", note: "٦ نسخ لكل مكان، كلها من حقائق المنتج" },
  { key: "sections", label: "الأقسام والترتيب", note: "٨ ترتيبات جاهزة + ترتيب حر" },
  { key: "blocks", label: "أشكال الأقسام", note: "المميزات · الدليل · الأسئلة · CTA · الفوتر" },
  { key: "checkout", label: "الفورم والدفع", note: "٤ أشكال، ٤ حقول كحد أقصى، دفع عند الاستلام" },
  { key: "buttons", label: "الأزرار", note: "المقاس والحواف واللون والنص" },
  { key: "policy", label: "السياسات", note: "المحتوى من حقائق مؤكدة بس" },
  { key: "code", label: "كود مخصص", note: "CSS للصفحة أو لسكشن واحد — معزول ومأمّن، وبيتطبق بعد ستايل الصفحة فبيغلب" },
  { key: "type", label: "الخط لكل عنصر", note: "حجم ووزن ولون لكل عنصر على حدة — مش للمتجر كله" },
];

const themeOptions = [
  { value: "a", label: "A · نظيف كحلي" },
  { value: "b", label: "B · بلوكات جريئة" },
  { value: "c", label: "C · ناعم فخم" },
];

const fontOptions = FONTS.map((f) => ({ value: f.key, label: f.label }));
const paletteOptions = PALETTES.map((p) => ({ value: p.key, label: p.label }));
const heroOptions = HEROES.map((h) => ({
  value: h,
  label: { full: "صورة كاملة العرض", split: "صورة ونص جنب بعض", stacked: "فوق بعض", overlay: "النص على الصورة", none: "من غير صورة" }[h],
}));
const galleryOptions = GALLERIES.map((g) => ({ value: g, label: { large: "صورة كبيرة", grid: "شبكة", thumbs: "مصغّرات" }[g] }));
const checkoutOptions = CHECKOUTS.map((c) => ({ value: c, label: { one: "خطوة واحدة", bundleTop: "الباقة فوق الفورم", two: "خطوتين", coupon: "مع كود خصم" }[c] }));
const policyOptions = POLICIES.map((p) => ({ value: p, label: { accordion: "أكورديون", aside: "سطور قصيرة", footer: "روابط في الفوتر" }[p] }));
const orderOptions = Object.entries(ORDER_PRESETS).map(([key, preset]) => ({ value: key, label: preset.label }));

// Every element the merchant can set on its own. The selector is the element's own name in the
// published html, so a field here that changes nothing is visible as a test failure, not as a
// control that saves and does nothing. One list feeds the schema, the renderer and the preview.
export type TypeElement = {
  key: string;
  label: string;
  /** The element's selector in the rendered page. */
  selector: string;
  size: number;
  weight: string;
  color: string;
  /** The colour key differs from `${key}Color` for one element only, for history. */
  colorKey?: string;
};

export const TYPE_ELEMENTS: TypeElement[] = [
  { key: "h1", label: "العنوان الرئيسي", selector: "h1", size: 30, weight: "800", color: "#0b1220" },
  { key: "sub", label: "السطر الفرعي", selector: ".sub", size: 16, weight: "400", color: "#4a5568" },
  { key: "price", label: "السعر الحالي", selector: ".price .now", size: 30, weight: "800", color: "#00163A" },
  { key: "badge", label: "شارة الخصم", selector: ".off", size: 13, weight: "700", color: "#ffffff", colorKey: "badgeColor2" },
  { key: "btn", label: "الزر", selector: ".btn", size: 16, weight: "800", color: "#ffffff" },
  { key: "trust", label: "سطر الثقة", selector: ".trustline", size: 13, weight: "400", color: "#4a5568" },
  { key: "h2", label: "عنوان القسم", selector: "h2", size: 22, weight: "800", color: "#0b1220" },
  { key: "cardText", label: "نص الميزة", selector: ".card p", size: 15, weight: "400", color: "#3b4657" },
  { key: "question", label: "السؤال", selector: "summary", size: 16, weight: "700", color: "#0b1220" },
  { key: "footer", label: "سطر الفوتر", selector: ".foot .small", size: 12, weight: "400", color: "#5a6472" },
  { key: "formLabel", label: "اسم الحقل في الفورم", selector: "form label", size: 13, weight: "600", color: "#3b4657" },
];

const TYPE_RHYTHM: Field[] = [
  { key: "h1LineHeight", label: "العنوان — تباعد الأسطر", group: "type", type: "range", min: 1, max: 2, step: 0.05, unit: "×", value: 1.4 },
  { key: "h1Spacing", label: "العنوان — تباعد الحروف", group: "type", type: "range", min: -2, max: 4, step: 0.5, unit: "px", value: 0 },
  { key: "subLineHeight", label: "النص — تباعد الأسطر", group: "type", type: "range", min: 1.2, max: 2.2, step: 0.05, unit: "×", value: 1.7 },
  { key: "subSpacing", label: "النص — تباعد الحروف", group: "type", type: "range", min: -1, max: 3, step: 0.5, unit: "px", value: 0 },
  { key: "sectionPad", label: "مسافة كل قسم (فوق وتحت)", group: "sections", type: "range", min: 8, max: 56, step: 2, unit: "px", value: 22 },
  { key: "btnHoverColor", label: "لون الزر عند المرور", group: "buttons", type: "color", value: "#0b2b5e" },
];

const LAYOUT_FIELDS: Field[] = [
  { key: "containerWidth", label: "عرض الحاوية", group: "sections", type: "range", min: 720, max: 1280, step: 20, unit: "px", value: 1000 },
  { key: "heroAlign", label: "محاذاة نص الهيرو", group: "hero", type: "select", options: [{ value: "right", label: "يمين" }, { value: "center", label: "وسط" }], value: "right" },
  { key: "featuresColumns", label: "أعمدة المميزات", group: "blocks", type: "select", options: [{ value: "2", label: "عمودين" }, { value: "3", label: "٣ أعمدة" }], value: "2" },
  { key: "showBadge", label: "إظهار شارة الخصم", group: "blocks", type: "toggle", value: true },
  // Off for a new page. A struck price the merchant never typed is a discount the shop invented, and on a
  // cash-on-delivery page it is the first number a customer reads. She turns it on when she has a price to
  // strike, and the renderer refuses to print one that is not higher than what she charges.
  { key: "showWasPrice", label: "إظهار السعر المشطوب", group: "hero", type: "toggle", value: false },
  { key: "showTrustLine", label: "إظهار سطر الثقة تحت الهيرو", group: "hero", type: "toggle", value: true },
  { key: "showCountdown", label: "إظهار العدّاد التنازلي", group: "hero", type: "toggle", value: true },
  { key: "offerEndsAt", label: "العرض بينتهي في (تاريخ ووقت)", group: "hero", type: "text", value: "", help: "اكتبي التاريخ بصيغة 2026-12-31T23:59 — لو فاضي أو عدّى، العدّاد مش بيتولد" },
  { key: "showStock", label: "إظهار عدّاد المخزون (لو المتجر باعت رقم)", group: "hero", type: "toggle", value: true },
  { key: "metaPixelId", label: "معرّف بيكسل ميتا (Meta Pixel ID)", group: "policy", type: "text", value: "", help: "لو فاضي مفيش سكربت بيتحمّل خالص" },
  // A developer's own CSS. The page-level box writes rules as they are; a per-section box is
  // `css_<key>` (e.g. `css_hero`) and its rules are scoped to that section by the renderer.
  { key: "customCss", label: "CSS للصفحة", group: "code", type: "text", value: "", help: "قواعد عادية بتتطبق على الصفحة كلها. لو فاضي مفيش حاجة بتتضاف" },
  { key: "tiktokPixelId", label: "معرّف بيكسل تيك توك (TikTok Pixel ID)", group: "policy", type: "text", value: "" },
  { key: "ga4Id", label: "معرّف قياس جوجل (GA4)", group: "policy", type: "text", value: "" },
];

const WEIGHTS = ["300", "400", "500", "600", "700", "800", "900"].map((w) => ({ value: w, label: w }));

const typeFields: Field[] = TYPE_ELEMENTS.flatMap((element) => [
  { key: `${element.key}Size`, label: `${element.label} — الحجم`, group: "type", type: "range" as const, min: 10, max: 64, step: 1, unit: "px", value: element.size },
  { key: `${element.key}Weight`, label: `${element.label} — الوزن`, group: "type", type: "select" as const, options: WEIGHTS, value: element.weight },
  { key: `${element.key}${element.key === "badge" ? "Color2" : "Color"}`, label: `${element.label} — اللون`, group: "type", type: "color" as const, value: element.color },
]);

export const FIELDS: Field[] = [
  ...typeFields,
  ...TYPE_RHYTHM,
  ...LAYOUT_FIELDS,

  // بريست النشاط
  {
    key: "activity",
    label: "نشاط المتجر",
    group: "preset",
    type: "select",
    options: [{ value: "", label: "من غير بريست — الإعدادات اللي أنا ظابطاها" }, ...ACTIVITIES.map((a) => ({ value: a.key, label: `${a.label} · ${a.examples}` }))],
    value: "",
    help: "البريست بيملا الإعدادات الافتراضية بس، وأي حاجة تعدّليها بعده بتفضل زي ما هي",
  },
  // الهوية
  { key: "theme", label: "ستايل الثيم", group: "identity", type: "select", options: themeOptions, value: "b" },
  { key: "font", label: "الخط", group: "identity", type: "select", options: fontOptions, value: "cairo" },
  { key: "fontSize", label: "حجم النص الأساسي", group: "identity", type: "range", min: 14, max: 19, step: 1, unit: "px", value: 16 },
  { key: "radius", label: "حواف الكروت", group: "identity", type: "range", min: 0, max: 24, step: 2, unit: "px", value: 12 },

  // الألوان
  { key: "palette", label: "باليت جاهز", group: "colors", type: "select", options: paletteOptions, value: "navy" },
  { key: "bgColor", label: "لون الخلفية", group: "colors", type: "color", value: "" },
  { key: "accentColor", label: "اللون الأساسي (أزرار وعناوين)", group: "colors", type: "color", value: "" },
  { key: "inkColor", label: "لون النص", group: "colors", type: "color", value: "" },
  { key: "badgeColor", label: "لون الشارات والأسعار", group: "colors", type: "color", value: "" },
  { key: "lineColor", label: "لون الحدود والفواصل", group: "colors", type: "color", value: "#e5e8ee" },
  { key: "panelColor", label: "خلفية الكروت", group: "colors", type: "color", value: "#ffffff" },
  { key: "softColor", label: "خلفية ثانوية (أقسام متبادلة)", group: "colors", type: "color", value: "#eef1f6" },
  { key: "linkColor", label: "لون الروابط", group: "colors", type: "color", value: "#00163A" },
  { key: "stripBg", label: "لون شريط الثقة", group: "colors", type: "color", value: "" },
  { key: "stripInk", label: "لون نص شريط الثقة", group: "colors", type: "color", value: "" },
  { key: "headerBg", label: "لون خلفية الهيدر", group: "colors", type: "color", value: "" },
  { key: "headerInk", label: "لون نص الهيدر", group: "colors", type: "color", value: "" },
  { key: "footerBg", label: "لون خلفية الفوتر", group: "colors", type: "color", value: "" },
  { key: "footerInk", label: "لون نص الفوتر", group: "colors", type: "color", value: "" },
  { key: "btnBg", label: "لون زر الطلب", group: "colors", type: "color", value: "" },
  { key: "btnInk", label: "لون نص زر الطلب", group: "colors", type: "color", value: "" },
  { key: "btnHoverBg", label: "لون الزر عند المرور", group: "colors", type: "color", value: "" },
  { key: "priceNow", label: "لون السعر", group: "colors", type: "color", value: "" },
  { key: "priceWas", label: "لون السعر المشطوب", group: "colors", type: "color", value: "" },
  { key: "offBg", label: "لون شارة الخصم", group: "colors", type: "color", value: "" },
  { key: "offInk", label: "لون نص شارة الخصم", group: "colors", type: "color", value: "" },
  { key: "ratingInk", label: "لون سطر التقييم", group: "colors", type: "color", value: "" },
  { key: "cardBg", label: "لون الكروت", group: "colors", type: "color", value: "" },
  { key: "cardBorder", label: "حدود الكروت", group: "colors", type: "color", value: "" },
  { key: "inputBg", label: "خلفية خانات الفورم", group: "colors", type: "color", value: "" },
  { key: "inputInk", label: "نص خانات الفورم", group: "colors", type: "color", value: "" },
  { key: "inputBorder", label: "حدود خانات الفورم", group: "colors", type: "color", value: "" },
  { key: "shadowInk", label: "لون الظل", group: "colors", type: "color", value: "" },
  { key: "demobadgeInk", label: "لون شارة الديمو", group: "colors", type: "color", value: "" },
  { key: "trustInk", label: "لون سطور الثقة", group: "colors", type: "color", value: "" },
  { key: "faqInk", label: "لون عناوين الأسئلة", group: "colors", type: "color", value: "" },
  { key: "stickyBg", label: "خلفية الشريط السفلي", group: "colors", type: "color", value: "" },


  // الهيرو والصور
  { key: "hero", label: "شكل الهيرو", group: "hero", type: "select", options: heroOptions, value: "full" },
  { key: "gallery", label: "شكل الصور", group: "hero", type: "select", options: galleryOptions, value: "thumbs" },
  { key: "heroImage", label: "الصورة اللي تبدأ بيها", group: "hero", type: "range", min: 0, max: 4, step: 1, unit: "صورة", value: 0, help: "١ = أول صورة من صور المنتج" },
  { key: "showRating", label: "إظهار التقييم", group: "hero", type: "toggle", value: true },
  // The clip: a link the merchant owns and a still for the first frame. Empty means no section, not
  // an empty player — a video nobody chose is worse than no video.
  { key: "video", label: "الفيديو", group: "hero", type: "text", media: "video", value: "", help: "لو فاضي مفيش قسم فيديو خالص — ارفع فيديو من جهازك أو حط لينك .mp4" },
  { key: "videoPoster", label: "صورة الغلاف قبل تشغيل الفيديو", group: "hero", type: "text", media: "image", value: "", help: "اختياري — ارفع صورة أو حط لينك، ولو فاضي أول إطار من الفيديو" },
  // The upsell: a second product the merchant names herself. No name or no link means no section —
  // the page never guesses what else the shop sells.
  // The picker first, the typed lines after it: a product the store already lists carries its own
  // name, price and link, so the page follows the store instead of a copy of it.
  { key: "upsellProduct", label: "منتج الترقية من المتجر", group: "blocks", type: "entity", entity: "store_products", value: "", help: "منتجات متجرك — اللي تختاريه بياخد اسمه وسعره ولينكه من المتجر، ولو مخفي القسم مش بيظهر" },
  { key: "upsellName", label: "اسم المنتج التاني في الترقية", group: "blocks", type: "text", value: "", help: "لو فاضي مفيش قسم ترقية خالص" },
  { key: "upsellPrice", label: "سعره (زي ما هو مكتوب في المتجر)", group: "blocks", type: "text", value: "", help: "اختياري — لو فاضي السعر مش بيظهر" },
  { key: "upsellHref", label: "لينك المنتج التاني", group: "blocks", type: "text", value: "", help: "لازم مع الاسم — من غيره القسم مش بيظهر" },

  // الكوبي
  { key: "headlineIndex", label: "الهيدلاين", group: "content", type: "range", min: 0, max: 5, step: 1, unit: "نسخة", value: 0 },
  { key: "t_headline", label: "العنوان الرئيسي (الهيدلاين)", group: "text", type: "text", value: "" },
  { key: "t_subhead", label: "السطر الفرعي تحت العنوان", group: "text", type: "text", value: "" },
  { key: "t_cta", label: "نص الزرار", group: "text", type: "text", value: "" },
  { key: "t_b1", label: "ميزة ١", group: "text", type: "text", value: "" },
  { key: "t_b2", label: "ميزة ٢", group: "text", type: "text", value: "" },
  { key: "t_b3", label: "ميزة ٣", group: "text", type: "text", value: "" },
  { key: "t_b4", label: "ميزة ٤", group: "text", type: "text", value: "" },
  { key: "t_b5", label: "ميزة ٥", group: "text", type: "text", value: "" },
  { key: "t_b6", label: "ميزة ٦", group: "text", type: "text", value: "" },
  { key: "t_faq1q", label: "سؤال ١", group: "text", type: "text", value: "" },
  { key: "t_faq1a", label: "جواب ١", group: "text", type: "text", value: "" },
  { key: "t_faq2q", label: "سؤال ٢", group: "text", type: "text", value: "" },
  { key: "t_faq2a", label: "جواب ٢", group: "text", type: "text", value: "" },
  { key: "t_faq3q", label: "سؤال ٣", group: "text", type: "text", value: "" },
  { key: "t_faq3a", label: "جواب ٣", group: "text", type: "text", value: "" },
  { key: "t_faq4q", label: "سؤال ٤", group: "text", type: "text", value: "" },
  { key: "t_faq4a", label: "جواب ٤", group: "text", type: "text", value: "" },
  { key: "t_closing", label: "سطر الإغلاق قبل الفوتر", group: "text", type: "text", value: "" },
  // The line under the quantity field when the product has nothing left. The renderer already prints
  // it (`T("form.sold_out") || "مش متاح دلوقتي"`), but it had no field, so the merchant could see the
  // sentence on her page and had no way to change it.
  { key: "t_sold_out", label: "نص «مش متاح دلوقتي» تحت الكمية", group: "text", type: "text", value: "" },
  // The free text block: the merchant's own words, in his own paragraphs, with nothing generated.
  // A picture on its own, with its own words under it — not the hero's gallery.
  // The slider: the merchant's own pictures, one per line, in the order she wants them. Empty falls
  // back to the product's own photos — never to stock pictures.
  { key: "sliderUrls", label: "صور السلايدر (رابط في كل سطر)", group: "hero", type: "text", value: "", help: "لو فاضي بيستخدم صور المنتج" },
  { key: "sliderCaptions", label: "تعليقات السلايدر (سطر لكل صورة)", group: "hero", type: "text", value: "" },
  { key: "imageUrl", label: "الصورة", group: "hero", type: "text", media: "image", value: "", help: "ارفع صورة من جهازك أو حط لينك" },
  { key: "imageAlt", label: "وصف الصورة (للقارئ الشاشي)", group: "hero", type: "text", value: "" },
  { key: "imageCaption", label: "تعليق تحت الصورة", group: "hero", type: "text", value: "" },
  // The merchant's own HTML. It is cleaned on the way into the page (lib/landing/html.ts), not trusted
  // because it came from the editor.
  // The store's own products, read on the server from the store's table: the page prints the shop's
  // current prices and links, never a copy typed here.
  // The categories the merchant names herself: name | image | link, one per line. Nothing here is
  // read from the store, so the page never pretends these came from the shop's own catalogue.
  { key: "categoriesText", label: "الفئات (اسم | صورة | لينك — سطر لكل فئة)", group: "text", type: "text", value: "", help: "مكتوبة بيدك، مش مقروءة من المتجر" },
  { key: "productsTitle", label: "عنوان قسم المنتجات", group: "text", type: "text", value: "", help: "اختياري — سيبيه فاضي ومفيش عنوان" },
  { key: "htmlCode", label: "كود HTML (بيتنقّى قبل النشر)", group: "text", type: "text", value: "", help: "سكربتات وستايلات وأي كود بيشغّل حاجة بيتشال — الكلمات والجداول واللينكات بتفضل" },
  { key: "textTitle", label: "عنوان قسم النص", group: "text", type: "text", value: "" },
  { key: "textBody", label: "نص القسم (سطر فاضي بين الفقرات)", group: "text", type: "text", value: "" },
  { key: "showDemoBadge", label: "إظهار شارة «نموذج توضيحي»", group: "text", type: "toggle", value: true },
  { key: "subheadIndex", label: "السطر الفرعي", group: "content", type: "range", min: 0, max: 5, step: 1, unit: "نسخة", value: 0 },
  { key: "offerIndex", label: "وصف العرض", group: "content", type: "range", min: 0, max: 5, step: 1, unit: "نسخة", value: 0 },
  { key: "ctaIndex", label: "نص الزرار", group: "content", type: "range", min: 0, max: 5, step: 1, unit: "نسخة", value: 0 },
  { key: "closingIndex", label: "سطر الإغلاق", group: "content", type: "range", min: 0, max: 5, step: 1, unit: "نسخة", value: 0 },

  // الأقسام والترتيب
  { key: "orderPreset", label: "ترتيب جاهز", group: "sections", type: "select", options: orderOptions, value: "classic" },
  { key: "order", label: "الترتيب الحر", group: "sections", type: "order", value: [...SECTION_KEYS] },
  // The bar above the header, in the three shapes a store's announcement bar comes in: one line, a
  // line that rotates between the lines, and a line that runs. All three print the store's own trust
  // lines; the two that move stop dead when the phone asks for less motion.
  { key: "stripShape", label: "شكل الشريط العلوي", group: "blocks", type: "select", options: [{ value: "static", label: "سطر ثابت" }, { value: "slider", label: "سطر بيتقلّب" }, { value: "marquee", label: "سطر ماشي" }], value: "static" },
  { key: "showWhatsapp", label: "زر واتساب", group: "sections", type: "toggle", value: true },
  { key: "showSticky", label: "الشريط الثابت تحت", group: "sections", type: "toggle", value: true },
  { key: "galleryVideo", label: "الفيديو في المعرض", group: "hero", type: "select", options: [{ value: "after", label: "بعد أول صورة" }, { value: "first", label: "أول حاجة" }, { value: "off", label: "من غير فيديو" }], value: "after", help: "بيستخدم نفس كليب قسم الفيديو، فالشاري يشوف المنتج بيتحرك قبل ما ينزل" },
  { key: "showBarQty", label: "تحكم الكمية في الشريط", group: "sections", type: "toggle", value: true, help: "بيكتب خانة الكمية اللي في الفورم، فالإجمالي بيتحسب في مكان واحد" },

  // أشكال الأقسام
  { key: "proof", label: "الدليل الاجتماعي", group: "blocks", type: "select", options: [{ value: "rating", label: "كارت تقييم" }, { value: "quote", label: "اقتباس" }, { value: "split", label: "التقييم والاقتباس جنب بعض" }], value: "rating" },
  { key: "faq", label: "الأسئلة", group: "blocks", type: "select", options: [{ value: "accordion", label: "أكورديون" }, { value: "twocol", label: "عمودين" }, { value: "numbered", label: "قائمة مرقّمة مفتوحة" }], value: "accordion" },
  { key: "cta", label: "الـCTA", group: "blocks", type: "select", options: [{ value: "sticky", label: "شريط سفلي" }, { value: "repeated", label: "متكرر في الأقسام" }], value: "sticky" },
  { key: "footer", label: "الفوتر", group: "blocks", type: "select", options: [{ value: "wide", label: "واسع" }, { value: "simple", label: "بسيط" }], value: "wide" },
  // The comparison is the shop's own packages against each other — no competitor's name, no number
  // that is not the store's. The column that differs is the one the shopper pays by.
  { key: "videoLayout", label: "شكل الفيديو", group: "blocks", type: "select", options: [{ value: "cinema", label: "فيديو كبير لوحده" }, { value: "split", label: "فيديو جنبه الكلام" }], value: "cinema" },
  { key: "specsLayout", label: "شكل المواصفات", group: "blocks", type: "select", options: [{ value: "table", label: "جدول" }, { value: "cards", label: "كروت" }], value: "table", help: "نفس الصفوف، تتقرأ بالنزول أو بالعرض" },
  { key: "trustLayout", label: "شكل الثقة والضمان", group: "blocks", type: "select", options: [{ value: "strip", label: "سطر واحد" }, { value: "grid", label: "شبكة بعلامات" }], value: "strip" },
  { key: "boxLayout", label: "شكل «إيه في العلبة»", group: "blocks", type: "select", options: [{ value: "columns", label: "كارتين جنب بعض" }, { value: "checklist", label: "قائمة بعلامات" }], value: "columns" },
  { key: "offerLayout", label: "شكل العرض والسعر", group: "blocks", type: "select", options: [{ value: "wide", label: "سعر عريض لوحده" }, { value: "card", label: "كارت بشارة خصم" }, { value: "save", label: "سطر «وفّر كذا»" }], value: "wide", help: "الشكل اللي العين بتقع عليه بعد الهيرو" },
  // The description's own blocks in a shape that keeps a long page readable: stacked, an accordion,
  // or tabs. A block with nothing to say is dropped before any of the three is drawn.
  { key: "descLayout", label: "شكل الوصف", group: "blocks", type: "select", options: [{ value: "stack", label: "سطور" }, { value: "accordion", label: "أكورديون" }, { value: "tabs", label: "تابس" }], value: "stack", help: "التابس بتحط المميزات وإزاي بياخده والعلبة والضمان في شريط واحد — والتاب الفاضي مش بيظهر" },
  { key: "compareColumn", label: "عمود المقارنة", group: "blocks", type: "select", options: [{ value: "unit", label: "سعر القطعة" }, { value: "discount", label: "الخصم مقابل القطعة" }], value: "unit", help: "سعر القطعة هو اللي بيبيع — الخصم بديل لو الباقات قريبة" },
  { key: "showSinglePiece", label: "ضم القطعة الواحدة للمقارنة", group: "blocks", type: "toggle", value: true, help: "لو قفلتها المقارنة بتبقى بين الباقات بس" },

  // الفورم
  { key: "checkout", label: "شكل التشيك أوت", group: "checkout", type: "select", options: checkoutOptions, value: "one" },
  { key: "askAddress", label: "اطلب العنوان", group: "checkout", type: "toggle", value: true, help: "الفورم ٤ حقول كحد أقصى — لو قفلت العنوان يبقى ٣" },

  // الأزرار
  { key: "buttonSize", label: "مقاس الزرار", group: "buttons", type: "select", options: [{ value: "md", label: "متوسط" }, { value: "lg", label: "كبير" }, { value: "xl", label: "أكبر" }], value: "lg" },
  { key: "buttonRadius", label: "حواف الزرار", group: "buttons", type: "select", options: [{ value: "sharp", label: "حاد" }, { value: "soft", label: "ناعم" }, { value: "pill", label: "دائري" }], value: "soft" },
  { key: "buttonTone", label: "لون الزرار", group: "buttons", type: "select", options: [{ value: "solid", label: "مملي" }, { value: "outline", label: "إطار" }], value: "solid" },

  // السياسات
  { key: "policy", label: "شكل السياسات", group: "policy", type: "select", options: policyOptions, value: "accordion" },
];

// Every page word the renderer used to hardcode: one editor field per string, grouped by where it
// appears, so the merchant can rewrite any visible word and see it in the live preview.
for (const group of PAGE_TEXT_GROUPS) {
  GROUPS.push({ key: `txt_${group.key}`, label: `نصوص · ${group.label}`, note: "أي خانة تسيبيها فاضية بتفضل بنص الصفحة الأصلي" });
}
for (const text of PAGE_TEXTS) {
  FIELDS.push({ key: `x_${text.key.replace(/\./g, "_")}`, label: text.label, group: `txt_${text.group}`, type: "text", value: "" });
}

export function schemaDefaults(): Record<string, string | number | boolean | string[]> {
  const out: Record<string, string | number | boolean | string[]> = {};
  for (const field of FIELDS) out[field.key] = Array.isArray(field.value) ? [...field.value] : field.value;
  return out;
}

/** The option count this schema can produce, counted from the fields themselves. */
export function schemaCount(): number {
  let total = 1;
  for (const field of FIELDS) {
    if (field.type === "select") total *= field.options?.length ?? 1;
    else if (field.type === "range") total *= ((field.max ?? 0) - (field.min ?? 0)) / (field.step ?? 1) + 1;
    else if (field.type === "toggle") total *= 2;
    else if (field.type === "color") total *= 1; // colours are gated by contrast, not enumerated
    else if (field.type === "order") total *= 8;
  }
  return Math.round(total);
}
