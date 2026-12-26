// The page as a tree, for the panel that lets a merchant see it whole.
//
// A section is a row; under it sit the elements she can actually change. An element with no setting
// behind it is not in the tree: a map that lists streets you cannot walk down is worse than no map.
import { BLOCK_BY_KEY, BLOCKS } from "../landing/blocks";
import { FIELDS } from "../landing/schema";

export type TreeElement = {
  /** The setting that moves this element. */
  key: string;
  /** What she reads in the tree. */
  label: string;
  /** The field's kind, so the panel knows whether it can be hidden, typed into or picked. */
  type: string;
};

export type TreeNode = {
  key: string;
  label: string;
  elements: TreeElement[];
};

const LABELS: Record<string, string> = {
  t_headline: "العنوان",
  t_subhead: "السطر تحت العنوان",
  t_cta: "نص الزرار",
  t_closing: "السطر الأخير",
  hero: "شكل الهيرو",
  heroImage: "الصورة",
  gallery: "معرض الصور",
  showWasPrice: "السعر القديم",
  showStock: "سطر الستوك",
  showCountdown: "العدّاد",
  offerEndsAt: "آخر ميعاد للعرض",
  offerIndex: "جملة العرض",
  headlineIndex: "نسخة العنوان",
  subheadIndex: "نسخة السطر",
  ctaIndex: "نسخة الزرار",
  showBadge: "شارة الخصم",
  showTrustLine: "سطر الثقة",
  showRating: "التقييم",
  proof: "شكل الدليل",
  faq: "شكل الأسئلة",
  checkout: "شكل الفورم",
  askAddress: "خانة العنوان",
  buttonSize: "مقاس الزرار",
  buttonRadius: "استدارة الزرار",
  buttonTone: "لون الزرار",
  cta: "شكل زرار الشراء",
  showSticky: "الشريط الثابت",
  showWhatsapp: "زرار واتساب",
  footer: "شكل الفوتر",
  policy: "شكل السياسة",
  sectionPad: "المسافة بين الأقسام",
};

// A block's advanced list holds every setting measured to move the block, and some of them move the
// page somewhere else: the header's COD line is not part of the features section even though the
// probe saw it move. The tree shows what is drawn inside the section, so each section keeps its own
// keys and drops the rest — a map that lists streets you cannot walk down is worse than no map.
const OWN: Record<string, RegExp> = {
  header: /^(t_cta|ctaIndex|btnSize|x_header_)/,
  hero: /^(t_headline|t_subhead|t_cta|hero|heroImage|gallery|show|offerEndsAt|headlineIndex|subheadIndex|ctaIndex|x_hero_)/,
  offer: /^(show|offer|price)/,
  features: /^(t_b[1-6]|cta|x_features_(title|in_box|with_order|specs_title)|x_details_)/,
  box: /^(x_features_(box_title|in_box|with_order)|x_details_box)/,
  specs: /^(x_features_specs|x_details_what|h2)/,
  proof: /^(proof|showRating|x_proof_)/,
  trust: /^(x_proof_trust|offerIndex|h2)/,
  order: /^(checkout|askAddress|t_cta|ctaIndex|x_form_)/,
  faq: /^(faq|t_faq|x_faq_)/,
  policy: /^(policy|showWhatsapp|t_closing|closingIndex|showSticky|x_float_cta|x_shipping_policy|x_footer_|showDemoBadge|x_badge_demo)/,
  footer: /^(footer|x_footer_)/,
  strip: /^(x_header_)/,
};

/** What she can change inside each section, in the order it appears on the page. */
export function pageTree(order: string[]): TreeNode[] {
  const fieldByKey = new Map(FIELDS.map((field) => [field.key, field]));
  const out: TreeNode[] = [];
  for (const key of order) {
    const block = BLOCK_BY_KEY[key];
    if (!block) continue;
    const keys = [...block.controls, ...block.advanced];
    const elements: TreeElement[] = [];
    for (const control of keys) {
      const own = OWN[key];
      if (own && !own.test(control)) continue;
      const field = fieldByKey.get(control);
      if (!field) continue;
      elements.push({ key: control, label: LABELS[control] ?? field.label ?? control, type: field.type });
    }
    out.push({ key, label: block.label, elements });
  }
  return out;
}

/** Every section that exists in the drawer, so the panel and the drawer cannot drift apart. */
export function knownSections(): string[] {
  return BLOCKS.map((block) => block.key);
}
