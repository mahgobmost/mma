// The settings of the two platforms merchants compare us with, imported as a catalogue next to our
// own schema. Every imported setting ends with a decision, not a shrug: it is live (mapped to the
// editor field that does the job), or it is closed with the reason written down. A setting that is
// neither is "pending", and pending is a debt this file pays off wave by wave.
import catalogue from "./imported-schema.json";

export type ImportedSetting = {
  id: string;
  label: string;
  type: string;
  default: unknown;
  options: unknown;
  min: number | null;
  max: number | null;
  step: number | null;
  confidence: string;
  originalType: string | null;
};

export type ImportedGroup = {
  platform: string;
  group: string;
  subgroup: string | null;
  settings: ImportedSetting[];
};

export type Support = "live" | "closed" | "pending";

/** What happened to a setting: it works here, or it has no place on a landing page and why. */
export type Fate = { support: "live"; field: string } | { support: "closed"; reason: string };

/**
 * Wave 1, the Shopify theme settings, decided subgroup by subgroup. The label alone is not enough:
 * "Corner radius" under `buttons` is our button corner, under `media` it is a shape we do not draw.
 * A setting is live only where the same word means the same element on our page.
 */
const THEME_LIVE: Record<string, Record<string, string>> = {
  colors: { color_schemes: "palette" },
  typography: { Font: "font", Scale: "fontSize" },
  layout: {
    "Page width": "containerWidth",
    "Space between template sections": "sectionPad",
    "Horizontal space": "sectionPad",
    "Vertical space": "sectionPad",
  },
  buttons: { "Corner radius": "buttonRadius" },
  content_containers: { "Corner radius": "radius" },
  badges: { "Sale badge color scheme": "badgeColor" },
};

/**
 * Wave 2, the Shopify section settings. Only the sections our page actually draws can decide
 * anything; a setting that belongs to a product page or a collection page is closed by name.
 */
const OUR_SECTIONS = new Set([
  "section_announcement_bar",
  "section_header",
  "section_image_banner",
  "section_slideshow",
  "section_rich_text",
  "section_multicolumn",
  "section_multirow",
  "section_collapsible_content",
  "section_image_with_text",
  "section_footer",
  "section_video",
  "section_disclosures",
  "section_collage",
]);

/** Padding and columns are the two section knobs our page has a page-wide version of. */
const SECTION_LIVE: Record<string, string> = {
  Top: "sectionPad",
  Bottom: "sectionPad",
  "Top margin": "sectionPad",
  Columns: "featuresColumns",
};

const HERO_SECTIONS = new Set(["section_image_banner", "section_slideshow"]);

const SECTION_CONTENT = /^(heading|text|caption|subheading|subtext|description|label|link|row content|row content from page|content)$/i;
const SECTION_IMAGE = /^(image|image 1|image 2|cover image|icon)$/i;
const SECTION_COLOUR = /(color scheme|secondary background)/i;

function sectionReason(label: string, group: string): string {
  if (SECTION_CONTENT.test(label)) return "محتوى القسم — نصوص صفحتنا كلها في «نصوص الصفحة»";
  if (SECTION_IMAGE.test(label)) return "صور القسم بتيجي من صور المنتج — مفيش رفع صور في صفحتنا";
  if (SECTION_COLOUR.test(label)) return "ألوان قسم واحد — صفحتنا بلوحة ألوان واحدة في «الألوان»";
  return `خاص بقسم «${group.replace("section_", "")}» ومالوش مقابل في صفحتنا`;
}

function sectionFate(group: string, label: string): Fate {
  if (!OUR_SECTIONS.has(group)) {
    return { support: "closed", reason: "قسم في صفحة تانية (منتج أو كولكشن أو مدونة أو بحث) — صفحتنا صفحة عرض واحدة" };
  }
  const field = SECTION_LIVE[label];
  if (field) return { support: "live", field };
  if (group === "section_header" && label === "Sticky header") return { support: "live", field: "showSticky" };
  if (group === "section_video" && label === "URL") return { support: "live", field: "video" };
  if (group === "section_video" && label === "Cover image") return { support: "live", field: "videoPoster" };
  if (HERO_SECTIONS.has(group) && /^(alignment|content alignment)$/i.test(label)) return { support: "live", field: "heroAlign" };
  return { support: "closed", reason: sectionReason(label, group) };
}

/**
 * Wave 3, everything else: the store's own administration — checkout, shipping, taxes, payments,
 * markets, emails, customer accounts, the catalogue. A landing page is one page with one COD form,
 * so almost all of it is closed; what survives is the handful of words and colours that land on the
 * page itself. Nothing is left pending: an administrative setting gets its family's reason.
 */
const CHECKOUT_LABELS: Record<string, string> = {
  "First name": "text:form.name",
  "Phone": "text:form.phone",
  "Street address": "text:form.address",
  "Order notes": "text:form.notes",
};

const STOREFRONT_LIVE: Record<string, string> = {
  "heading color": "h1Color",
  "hero heading color": "h1Color",
  "text color": "inkColor",
  "hero text color": "subColor",
  "accent color": "accentColor",
  "button background color": "accentColor",
  "button text color": "btnColor",
};

const STORE_CLOSED: Array<{ match: RegExp; reason: string }> = [
  { match: /email|notification/i, reason: "إيميلات المتجر وإشعاراته — مش جزء من صفحة لاندنج" },
  { match: /checkout/i, reason: "إعدادات تشيكاوت المتجر — صفحتنا بتجمع طلب COD بنموذجها الخاص" },
  { match: /(shipping|carrier|duties)/i, reason: "شحن المتجر — صفحتنا بتقرأ جدول شحن المحافظات" },
  { match: /tax/i, reason: "ضرايب المتجر — صفحتنا مش بتحسب ضرايب" },
  { match: /(payment|paypal|stripe|bacs|cheque|gateway)/i, reason: "بوابات دفع المتجر — صفحتنا دفع عند الاستلام" },
  { match: /(domain|language|market|currency|country)/i, reason: "أسواق ولغات وعملة المتجر — صفحتنا بتاخد عملة المنتج" },
  { match: /(account|customer|login)/i, reason: "حسابات العملاء في المتجر" },
  { match: /(discount|coupon)/i, reason: "كود خصم المتجر — صفحتنا بتستقبل الكود في الفورم" },
  { match: /(polic|refund|privacy|terms)/i, reason: "نصوص سياسات المتجر — صفحتنا بتعرض سطور السياسة من حقائق المنتج" },
  { match: /(product|catalog|inventory|stock|dimension|weight)/i, reason: "كتالوج المنتجات والمخزون — صفحتنا بتقرا منتج واحد" },
  { match: /(logo|brand|image|favicon)/i, reason: "شعار وصور المتجر — صفحتنا بتاخد اسم البراند وصور المنتج" },
  { match: /^(header|footer) /i, reason: "ألوان الهيدر والفوتر — صفحتنا بلوحة ألوان واحدة في «الألوان»" },
  { match: /^button alt /i, reason: "زرار بديل في المتجر — صفحتنا فيها زرار واحد" },
  { match: /^layout$/i, reason: "تخطيط واجهة المتجر — عندنا «أشكال الأقسام» بدله" },
];

/**
 * The store's own administration, by group. A checkout page's colours are not our page's colours,
 * and an email template's background is not a background we paint, so the family is decided before
 * any label rule can claim it.
 */
const GROUP_CLOSED: Array<{ match: RegExp; reason: string }> = [
  { match: /^admin_checkout/, reason: "إعدادات تشيكاوت المتجر — صفحتنا بتجمع طلب COD بنموذجها الخاص" },
  { match: /^admin_payments/, reason: "بوابات دفع المتجر — صفحتنا دفع عند الاستلام" },
  { match: /^admin_shipping/, reason: "شحن المتجر — صفحتنا بتقرأ جدول شحن المحافظات" },
  { match: /^admin_taxes/, reason: "ضرايب المتجر — صفحتنا مش بتحسب ضرايب" },
  { match: /^admin_(markets|languages|domains)/, reason: "أسواق ولغات ودومينات المتجر — صفحتنا بتاخد عملة المنتج" },
  { match: /^admin_notifications/, reason: "إشعارات المتجر — مش جزء من صفحة لاندنج" },
  { match: /^admin_customer_accounts/, reason: "حسابات العملاء في المتجر" },
  { match: /^admin_discounts/, reason: "كود خصم المتجر — صفحتنا بتستقبل الكود في الفورم" },
  { match: /^admin_(preferences|store_details|metafields)/, reason: "بيانات المتجر وإدارته — مش من إعدادات صفحة لاندنج" },
  { match: /^admin_policies/, reason: "نصوص سياسات المتجر — صفحتنا بتعرض سطور السياسة من حقائق المنتج" },
  { match: /^emails?$|^email_/, reason: "إيميلات المتجر وإشعاراته — مش جزء من صفحة لاندنج" },
  { match: /^payment_/, reason: "بوابات دفع المتجر — صفحتنا دفع عند الاستلام" },
  { match: /^shipping/, reason: "شحن المتجر — صفحتنا بتقرأ جدول شحن المحافظات" },
  { match: /^tax/, reason: "ضرايب المتجر — صفحتنا مش بتحسب ضرايب" },
  { match: /^products$/, reason: "كتالوج المنتجات — صفحتنا بتقرا منتج واحد" },
  { match: /^accounts$/, reason: "حسابات العملاء في المتجر" },
  { match: /^pos$/, reason: "نقاط البيع في المتجر" },
  { match: /^advanced$/, reason: "إعدادات المتجر المتقدمة (مسارات وأكواد) — مش من إعدادات صفحة لاندنج" },
];

function storeFate(group: string, label: string): Fate {
  if (group === "checkout_fields" && CHECKOUT_LABELS[label]) return { support: "live", field: CHECKOUT_LABELS[label] };
  if (group === "storefront_customizer" && STOREFRONT_LIVE[label]) return { support: "live", field: STOREFRONT_LIVE[label] };
  const family = GROUP_CLOSED.find((rule) => rule.match.test(group));
  if (family) return { support: "closed", reason: family.reason };
  // The label families come before the colour rules: an email background and a header background are
  // colours, but they are not the colour we paint, and a label rule would happily claim them.
  const familyLabel = STORE_CLOSED.find((rule) => rule.match.test(label)) ?? CLOSED.find((rule) => rule.match.test(label));
  if (familyLabel) return { support: "closed", reason: familyLabel.reason };
  const field = mappingFor(label);
  if (field) return { support: "live", field };
  return { support: "closed", reason: `إعداد إداري في المتجر (${group}) — مش من إعدادات صفحة لاندنج` };
}

/** The parts of a storefront our page has no version of: cards, inputs, dropdowns, a cart. */
const NO_EQUIVALENT = /^(product_cards|collection_cards|blog_cards|media|variant_pills|inputs|dropdowns_and_pop_ups|cart|search|menu)$/;

/** Everywhere else (the other platform groups), the label is the whole story. */
const MAPPINGS: Array<{ match: RegExp; field: string }> = [
  { match: /^color_? ?schemes?$/i, field: "palette" },
  { match: /^(color scheme|color_schemes)$/i, field: "palette" },
  { match: /^font$/i, field: "font" },
  { match: /^(body|base) font/i, field: "font" },
  { match: /heading.*font/i, field: "font" },
  { match: /^scale$/i, field: "fontSize" },
  { match: /(base )?font size/i, field: "fontSize" },
  { match: /(scale|font size)/i, field: "fontSize" },
  { match: /^page width$/i, field: "containerWidth" },
  { match: /^(space between template sections|horizontal space|vertical space)$/i, field: "sectionPad" },
  { match: /background colou?r/i, field: "bgColor" },
  { match: /text colou?r/i, field: "inkColor" },
  { match: /(body )?text colou?r/i, field: "inkColor" },
  { match: /(accent|primary) colou?r/i, field: "accentColor" },
  { match: /(sale|badge|discount).*colou?r/i, field: "badgeColor" },
  { match: /heading colou?r/i, field: "h1Color" },
  { match: /(border )?radius/i, field: "radius" },
  { match: /button.*(size|height)/i, field: "buttonSize" },
  { match: /button.*(radius|corner)/i, field: "buttonRadius" },
];

/**
 * Settings a single landing page has nowhere to put, each with the reason in the merchant's words.
 * The rule is deliberately label-shaped: the same label appears in a dozen subgroups and its fate is
 * the same in all of them, so one line answers for all of them.
 */
const CLOSED: Array<{ match: RegExp; reason: string }> = [
  { match: /email/i, reason: "إيميلات المتجر مش جزء من صفحة اللاندنج" },
  {
    match: /^(thickness|opacity|horizontal offset|vertical offset|blur)$/i,
    reason: "ظل أو شفافية عنصر — صفحتنا مفيهاش ظلال ولا طبقات شفافة",
  },
  { match: /^hover effect$/i, reason: "نوع حركة الزرار عند اللمس — عندنا لون الهوفر بس" },
  { match: /^reveal sections on scroll$/i, reason: "ظهور الأقسام مع السكرول — صفحتنا بتظهر كاملة مرة واحدة" },
  { match: /^(logo|brand logo|width|favicon)$/i, reason: "الشعار والـfavicon بيجوا من المتجر نفسه، مش من إعداد صفحة" },
  { match: /^(image|image width|image padding)$/i, reason: "صور الصفحة بتيجي من صور المنتج؛ مفيش إعداد صورة مستقل" },
  { match: /^style$/i, reason: "نمط بلوك خاص بثيم — مقابلنا في «أشكال الأقسام» (هيرو · مميزات · تقييمات · أسئلة)" },
  { match: /^position on cards$/i, reason: "ترتيب عناصر كارت منتج — مفيش كروت منتجات في صفحتنا" },
  { match: /^sold out badge color scheme$/i, reason: "شارة «خلص من المخزون» — صفحتنا بتعرض سطر المخزون بدلها" },
  { match: /^description$/i, reason: "نص بلوك بانر — نصوص صفحتنا كلها في «نصوص الصفحة»" },
  { match: /^headline$/i, reason: "عنوان بلوك البراند في الفوتر — عنوان صفحتنا في «نصوص الصفحة»" },
  { match: /^text alignment$/i, reason: "محاذاة نص كارت منتج — محاذاة الهيرو عندنا في «الهيرو والصور»" },
  { match: /^color scheme$/i, reason: "نظام ألوان خاص بقسم مش موجود في صفحتنا — ألوان الصفحة في «الألوان»" },
  {
    match: /^(facebook|instagram|youtube|tiktok|x \/ twitter|snapchat|pinterest|tumblr|vimeo)$/i,
    reason: "لينك سوشيال مش بيتعرض في صفحة لاندنج — الواتساب بس اللي ليه زرار",
  },
  {
    match: /^(search suggestions|product vendor|product price|currency codes|vendor|type|menu|collection|cart note)$/i,
    reason: "بحث أو فلترة أو سلّة أو قائمة تنقّل — صفحة لاندنج مفيهاش سلّة ولا قايمة",
  },
];

function themeFate(subgroup: string | null, label: string): Fate {
  const key = (subgroup ?? "").trim();
  const field = THEME_LIVE[key]?.[label];
  if (field) return { support: "live", field };
  const closed = CLOSED.find((rule) => rule.match.test(label));
  if (closed) return { support: "closed", reason: closed.reason };
  if (NO_EQUIVALENT.test(key)) {
    return { support: "closed", reason: `خاص بعنصر مش موجود في صفحة لاندنج (${key}) — كروت أو مدخلات أو قوائم` };
  }
  return { support: "closed", reason: `خاص بـ «${key || "الثيم"}» ومالوش مقابل في صفحة واحدة` };
}

/** The field that does this job, or "" when nothing does. */
export function mappingFor(label: string): string {
  for (const rule of MAPPINGS) {
    if (rule.match.test(label)) return rule.field;
  }
  return "";
}

/** The reason a setting has no place here, or "" when it does have one. */
export function reasonFor(label: string): string {
  if (mappingFor(label)) return "";
  for (const rule of CLOSED) {
    if (rule.match.test(label)) return rule.reason;
  }
  return "";
}

/** Live, closed with a reason, or still undecided. Wave 1 (the Shopify theme group) has no pending. */
export function fateFor(group: { platform: string; group: string; subgroup: string | null }, label: string): Fate | null {
  if (group.platform === "shopify" && group.group === "theme") return themeFate(group.subgroup, label);
  if (group.platform === "shopify" && group.group.startsWith("section_")) return sectionFate(group.group, label);
  return storeFate(group.group, label);
  return null;
}

export const IMPORTED: ImportedGroup[] = catalogue as ImportedGroup[];

export function importedStats(): {
  settings: number;
  groups: number;
  live: number;
  closed: number;
  pending: number;
  unsupported: number;
  unconfirmed: number;
  shopify: number;
  woocommerce: number;
} {
  let settings = 0;
  let live = 0;
  let closed = 0;
  let unconfirmed = 0;
  let shopify = 0;
  let woocommerce = 0;
  for (const group of IMPORTED) {
    for (const setting of group.settings) {
      if (setting.type === "header" || setting.type === "paragraph") continue;
      settings += 1;
      const fate = fateFor(group, setting.label);
      if (fate?.support === "live") live += 1;
      else if (fate?.support === "closed") closed += 1;
      if (setting.confidence === "unconfirmed") unconfirmed += 1;
      if (group.platform === "shopify") shopify += 1;
      else woocommerce += 1;
    }
  }
  return { settings, groups: IMPORTED.length, live, closed, pending: settings - live - closed, unsupported: settings - live, unconfirmed, shopify, woocommerce };
}

/** The imported catalogue, one row per platform group, with each setting's fate. */
export function importedCatalogue(): Array<{
  key: string;
  label: string;
  platform: string;
  settings: Array<{ label: string; type: string; support: Support; field: string; reason: string; unconfirmed: boolean }>;
}> {
  return IMPORTED.map((group) => ({
    key: `${group.platform}-${group.group}-${group.subgroup ?? ""}`,
    label: `${group.platform === "shopify" ? "Shopify" : "WooCommerce"} · ${group.group}${group.subgroup ? ` · ${group.subgroup}` : ""}`,
    platform: group.platform,
    settings: group.settings
      .filter((setting) => setting.type !== "header" && setting.type !== "paragraph")
      .map((setting) => {
        const fate = fateFor(group, setting.label);
        return {
          label: setting.label,
          type: setting.type,
          support: (fate ? fate.support : "pending") as Support,
          field: fate?.support === "live" ? fate.field : "",
          reason: fate?.support === "closed" ? fate.reason : "",
          unconfirmed: setting.confidence === "unconfirmed",
        };
      }),
  }));
}
