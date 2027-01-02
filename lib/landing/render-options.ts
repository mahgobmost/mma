// The landing page renderer with every dimension as an input. One function, one page: the theme,
// the font, the hero shape, the gallery shape, the section order, the checkout shape, the button
// shape, the policy shape and the palette are all chosen by the caller. Nothing factual is invented
// here — the words come from the copy engine, the numbers from the product's own facts.
import type { ProductFacts, LandingCopy } from "./product";
import { roundMoney } from "../money/round";
import { sanitizeHtml } from "./html";
import { shippingRows } from "../orders/shipping";
import { discountPercent } from "./product";
import { pageText } from "./copy";
import { pickUpsell, type StoreProduct } from "./store-products";
import { TYPE_ELEMENTS } from "./schema";
import { THEME_CSS } from "./theme";
import { cssForElementStyles, type ElementStyles } from "./element-styles";
import { designTokensCss, fontFacesCss } from "../store/design-tokens";
import { customCssBlock } from "./custom-code";
import { toIsoDate } from "./datetime";
export { THEME_CSS };
import { auditFor, describe } from "./a11y";
import type { Issue } from "./a11y";
import { FONT_CATALOG, fontByKey, fontHref } from "./fonts";
import {
  CHECKOUTS,
  FONTS,
  GALLERIES,
  HEROES,
  ORDER_PRESETS,
  PALETTES,
  POLICIES,
  SECTION_KEYS,
  contrast,
  type ButtonRadius,
  type ButtonSize,
  type ButtonTone,
  type CheckoutKey,
  type FontKey,
  type GalleryKey,
  type HeroKey,
  type PolicyKey,
  type SectionKey,
} from "./options";

// One shape for every number on the page. The copy engine sometimes writes ٦٩٩, and Arabic-Indic
// digits inside a right-to-left line are read back to front by the browser («٦٩٩» renders as «٩٩٦»),
// which on a price is not a typo, it is the wrong amount. The store itself writes 699 and 1,300, so
// the page does too, and a digit the reader cannot misread is worth more than a local convention.
export function toLatinDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\u06F0-\u06F9]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

export type RenderOptions = {
  /** False when the shop has no working coupon: the field is left out of the page entirely. */
  hasActiveCoupon?: boolean;
  /** The page's own order limits, published with it so the form and the server agree. */
  minQty?: number;
  maxQty?: number;
  theme: "a" | "b" | "c";
  /** The merchant's own CSS for the whole page, and per section (`{ hero: ".price{…}" }`). Scoped and
   *  sanitised by lib/landing/custom-code before it reaches the page. */
  customCss?: string;
  sectionCss?: Record<string, string>;
  /** Per-element overrides: size, weight, colour, alignment, spacing, one element at a time. */
  elementStyles?: ElementStyles;
  font: FontKey;
  hero: HeroKey;
  gallery: GalleryKey;
  features: "icons" | "cards";
  proof: "rating" | "quote" | "split";
  faq: "accordion" | "twocol" | "numbered";
  cta: "repeated" | "sticky";
  footer: "simple" | "wide";
  checkout: CheckoutKey;
  buttonSize: ButtonSize;
  buttonRadius: ButtonRadius;
  buttonTone: ButtonTone;
  policy: PolicyKey;
  /**
   * The page's sections, in order. An entry is a section key (`hero`), or a copy of one (`hero#2`):
   * a copy renders the same builders with its own settings, so editing it leaves the original alone.
   */
  order: string[];
  /** What a copy changes. Keyed by the copy's own id (`hero#2`), never by the section key. */
  instances?: Record<string, Partial<Omit<RenderOptions, "order" | "instances">>>;
  palette: string;
  headlineIndex: number;
  subheadIndex: number;
  offerIndex: number;
  ctaIndex: number;
  trustIndex: number;
  closingIndex: number;
  video?: string | null;
  videoPoster?: string | null;
  /** The categories the merchant typed: `name | image | link`, one per line. */
  categoriesText?: string | null;
  /** A heading for the store's product sections. Empty means no heading, not an empty one. */
  productsTitle?: string | null;
  /** The merchant's own HTML, cleaned before it reaches the page. Empty means no block at all. */
  htmlCode?: string | null;
  /** The slider: one URL per line, and one caption per line. Empty falls back to the product's photos. */
  sliderUrls?: string | null;
  sliderCaptions?: string | null;
  /** A picture on its own, with its own caption. Empty means no block at all. */
  imageUrl?: string | null;
  imageAlt?: string | null;
  imageCaption?: string | null;
  /** The free text block: the merchant's own title and paragraphs. Empty means no block at all. */
  textTitle?: string | null;
  textBody?: string | null;
  fontSize?: number;
  radius?: number;
  bgColor?: string;
  accentColor?: string;
  inkColor?: string;
  badgeColor?: string;
  heroImage?: number;
  showRating?: boolean;
  showWhatsapp?: boolean;
  showSticky?: boolean;
  /** The bar carries a quantity stepper as well as the price and the button. */
  showBarQty?: boolean;
  /** The clip joins the gallery: first, right after the first picture, or not at all. */
  galleryVideo?: "first" | "after" | "off";
  askAddress?: boolean;
  /** Per-element typography: size, weight and colour for every element the merchant can set. */
  h1Size?: number; h1Weight?: string; h1Color?: string;
  subSize?: number; subWeight?: string; subColor?: string;
  priceSize?: number; priceWeight?: string; priceColor?: string;
  badgeSize?: number; badgeWeight?: string; badgeColor2?: string;
  btnSize?: number; btnWeight?: string; btnColor?: string;
  trustSize?: number; trustWeight?: string; trustColor?: string;
  h2Size?: number; h2Weight?: string; h2Color?: string;
  cardTextSize?: number; cardTextWeight?: string; cardTextColor?: string;
  questionSize?: number; questionWeight?: string; questionColor?: string;
  footerSize?: number; footerWeight?: string; footerColor?: string;
  formLabelSize?: number; formLabelWeight?: string; formLabelColor?: string;
  /** Wave 1 of the imported settings: the colours, type rhythm and spacing a page needs. */
  lineColor?: string; panelColor?: string; softColor?: string; linkColor?: string;
  stripBg?: string;
  stripInk?: string;
  headerBg?: string;
  headerInk?: string;
  footerBg?: string;
  footerInk?: string;
  btnBg?: string;
  btnInk?: string;
  btnHoverBg?: string;
  priceNow?: string;
  priceWas?: string;
  offBg?: string;
  offInk?: string;
  ratingInk?: string;
  cardBg?: string;
  cardBorder?: string;
  inputBg?: string;
  inputInk?: string;
  inputBorder?: string;
  shadowInk?: string;
  demobadgeInk?: string;
  trustInk?: string;
  faqInk?: string;
  stickyBg?: string;
  h1LineHeight?: number; h1Spacing?: number;
  subLineHeight?: number; subSpacing?: number;
  sectionPad?: number; btnHoverColor?: string;
  /** Wave 2: layout and what the page shows. */
  containerWidth?: number; heroAlign?: "right" | "center"; featuresColumns?: 2 | 3;
  showBadge?: boolean;
  /** Off unless the merchant asked for it: a struck price is her claim, not the page's. */
  showWasPrice?: boolean;
  showTrustLine?: boolean;
  /** Counters: the offer's own end time, set by the merchant; nothing is counted from thin air. */
  offerEndsAt?: string; showCountdown?: boolean; showStock?: boolean;
  /** How the description's own blocks read: stacked, an accordion, or tabs. */
  descLayout?: "stack" | "accordion" | "tabs";
  /** The comparison: the shop's own packages against each other, never a competitor. */
  /**
   * The activity preset she picked. It travels with the options because it shapes the page: the
   * preview route and the publish route both lay its defaults under her own values before the page is
   * built, so the page records which preset it was built with. The renderer itself reads the values
   * the preset produced, never this name.
   */
  activity?: string;
  compareColumn?: "unit" | "discount"; showSinglePiece?: boolean;
  /** The shape of the price block under the hero: the number alone, a card, or the saving in words. */
  offerLayout?: "wide" | "card" | "save";
  /** The sections below the hero: same facts, a different arrangement. */
  specsLayout?: "table" | "cards";
  trustLayout?: "strip" | "grid";
  /** The bar above the header: one line, a line that rotates, or a line that runs. */
  stripShape?: "static" | "slider" | "marquee";
  boxLayout?: "columns" | "checklist";
  /** The clip on its own, or beside the words that introduce it. */
  videoLayout?: "cinema" | "split";
  /** The upsell: a second product the merchant names, prices and links herself. */
  upsellName?: string; upsellPrice?: string; upsellHref?: string;
  /** The store's product the merchant picked; empty means she typed the three lines herself. */
  upsellProduct?: string;
  /** The catalogue the pick is resolved against — read for her workspace at render time, never stored
   *  in the page, so a price change in the store lands on the page without her touching anything. */
  products?: StoreProduct[];
  /** The demo marker: shown unless the merchant turned it off. */
  showDemoBadge?: boolean;
  /** The merchant's shipping table, governorate → price. A governorate missing here is free. */
  shipping?: Record<string, number>;
  /** Measurement: the merchant's own pixels, fired only when she set them. */
  metaPixelId?: string; tiktokPixelId?: string; ga4Id?: string;
};

export const DEFAULT_OPTIONS: RenderOptions = {
  subColor: "",
  stripBg: "",
  stripInk: "",
  headerBg: "",
  headerInk: "",
  footerBg: "",
  footerInk: "",
  btnBg: "",
  btnInk: "",
  btnHoverBg: "",
  priceNow: "",
  priceWas: "",
  offBg: "",
  offInk: "",
  ratingInk: "",
  cardBg: "",
  cardBorder: "",
  inputBg: "",
  inputInk: "",
  inputBorder: "",
  shadowInk: "",
  demobadgeInk: "",
  trustInk: "",
  faqInk: "",
  stickyBg: "",
  showDemoBadge: true,
  theme: "b",
  font: "cairo",
  hero: "full",
  gallery: "thumbs",
  features: "cards",
  proof: "rating",
  faq: "accordion",
  cta: "sticky",
  footer: "wide",
  checkout: "one",
  buttonSize: "lg",
  buttonRadius: "soft",
  buttonTone: "solid",
  policy: "accordion",
  order: ORDER_PRESETS.classic!.order,
  palette: "navy",
  headlineIndex: 0,
  subheadIndex: 0,
  offerIndex: 0,
  ctaIndex: 0,
  trustIndex: 0,
  closingIndex: 0,
  video: null,
  videoPoster: null,
  categoriesText: null,
  productsTitle: null,
  htmlCode: null,
  sliderUrls: null,
  sliderCaptions: null,
  imageUrl: null,
  imageAlt: null,
  imageCaption: null,
  textTitle: null,
  textBody: null,
  offerLayout: "wide",
  specsLayout: "table",
  trustLayout: "strip",
  stripShape: "static",
  boxLayout: "columns",
  videoLayout: "cinema",
};

const ALLOWED = /[^\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFFA-Za-z0-9 .,:;!?٪%()«»\-–—/\n]/g;

/** Anything that is not Arabic, Latin, a digit or ordinary punctuation is dropped and reported. */
export function cleanText(text: string, dropped: Set<string>): string {
  const bad = text.replace(ALLOWED, (ch) => {
    if (!/\s/.test(ch)) dropped.add(ch);
    return "";
  });
  return bad.replace(/\s+/g, " ").replace(/\s+([،.!؟])/g, "$1").trim();
}

// A field the store does not state arrives as null. Escaping it as empty keeps the page standing
// instead of taking the whole render down on a `.replace` of null.
const esc = (t: string | null | undefined): string =>
  String(t ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // The single quote is what the analytics ids sit between: `fbq('init','…')`. An id that closes the
    // quote is a script in the merchant's page, running in every customer's browser.
    .replace(/'/g, "&#39;");
/**
 * An analytics id, only when it is the shape that provider issues.
 *
 * The ids are written inside a `<script>` between single quotes. Escaping the quote is the first line of
 * defence; this is the second, and the one that stops an id from being a script at all. A page whose id
 * is not the provider's shape renders without that provider rather than with a hole in it.
 */
const GA4 = /^G-[A-Z0-9]{4,20}$/i;
const analyticsId = (value: string | null | undefined, pattern: RegExp): string => {
  const id = String(value ?? "").trim();
  return pattern.test(id) ? id : "";
};
const metaId = (value: string | null | undefined): string => analyticsId(value, /^\d{15,16}$/);
const tiktokId = (value: string | null | undefined): string => analyticsId(value, /^[A-Z0-9]{20}$/);
const ga4Id = (value: string | null | undefined): string => analyticsId(value, GA4);

// An unknown price prints as nothing. The merchant's rule is that a number without a source is not
// published, and a landing that says «null ج.م» is worse than one that says nothing.
// The currency is the store's own word for its money, printed exactly as the store sends it. A store
// that says "ج.م" gets "ج.م", a store that says "EGP" gets "EGP", and a store that sends nothing gets
// a bare number rather than a symbol this page invented for it — a price in the wrong currency is a
// wrong price, and the landing page disagreeing with the shop it sells for is the one thing it cannot do.
const money = (v: number | null | undefined, c: string): string => (v === null || v === undefined || !Number.isFinite(v) ? "" : `${v.toLocaleString("en-US")}${c ? ` ${c}` : ""}`);


const BTN_HEIGHT: Record<ButtonSize, string> = { md: "46px", lg: "52px", xl: "58px" };
const BTN_RADIUS: Record<ButtonRadius, string> = { sharp: "6px", soft: "12px", pill: "999px" };

// A copy's name and its next id are string rules, so they live in a file the browser can import
// without the page builder; this module re-exports them so callers keep one import.
import { baseSection, nextCopyId } from "./section-keys";
export { baseSection, isCopyKey, nextCopyId } from "./section-keys";

/**
 * Sections in the order the caller asked for, ignoring unknown keys and repeated ids. A copy
 * (`hero#2`) is a section of its own here: it is not the duplicate that gets dropped, `hero` twice is.
 */
export function normalizeOrder(order: string[] | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of order ?? []) {
    const id = String(raw).trim();
    if (!SECTION_KEYS.includes(baseSection(id)) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  // Only what the caller asked for: a section left out of the order stays off the page.
  return out;
}

// The 27 governorates, and what this store charges to each. The rates come from the merchant's own
// table (`shipping_rates`, handed in through the options); a governorate she never priced is zero,
// which the form prints as free shipping rather than inventing a number.

export function renderLanding(
  facts: ProductFacts,
  copy: LandingCopy,
  bank: Record<"headline" | "subhead" | "offer" | "cta" | "trust" | "closing", string[]>,
  options: Partial<RenderOptions> = {},
): { html: string; gates: Array<{ gate: string; ok: boolean; note: string }>; contrastWarnings: Issue[] } {
  const o: RenderOptions = { ...DEFAULT_OPTIONS, ...options, order: normalizeOrder(options.order ?? DEFAULT_OPTIONS.order) };
  const SHIPPING = shippingRows(o.shipping);
  const SHIP_MAP: Record<string, number> = Object.fromEntries(SHIPPING);
  // One reader for every page word: the merchant's own text when she wrote it, the shipped string otherwise.
  const T = (key: string, vars?: Record<string, string | number>) => pageText(copy, key, vars);
  const skin = THEME_CSS[o.theme] ?? THEME_CSS.a!;
  const base = PALETTES.find((p) => p.key === o.palette) ?? PALETTES[0]!;
  const palette = {
    ...base,
    bg: o.bgColor || base.bg,
    accent: o.accentColor || base.accent,
    ink: o.inkColor || base.ink,
    badge: o.badgeColor || base.badge,
  };
  const picked = fontByKey(o.font) ?? FONT_CATALOG[0]!;
  // The colour controls: every one of them is a variable some rule draws with, so a picker that
  // changes nothing cannot exist. The default is today's page.
  const colorVars = `--subInk:${o.subColor || "var(--muted)"};--stripBg:${o.stripBg || "var(--accent)"};--stripInk:${o.stripInk || "#fff"};--headerBg:${o.headerBg || "transparent"};--headerInk:${o.headerInk || "var(--ink)"};--footerBg:${o.footerBg || "transparent"};--footerInk:${o.footerInk || "var(--muted)"};--btnBg:${o.btnBg || "var(--accent)"};--btnInk:${o.btnInk || "#fff"};--btnHoverBg:${o.btnHoverBg || "var(--accent)"};--priceNow:${o.priceNow || "var(--ink)"};--priceWas:${o.priceWas || "var(--muted)"};--offBg:${o.offBg || "var(--badge)"};--offInk:${o.offInk || "#fff"};--ratingInk:${o.ratingInk || "var(--muted)"};--cardBg:${o.cardBg || "var(--panel)"};--cardBorder:${o.cardBorder || "var(--line)"};--inputBg:${o.inputBg || "#ffffff"};--inputInk:${o.inputInk || "var(--ink)"};--inputBorder:${o.inputBorder || "var(--line)"};--shadowInk:${o.shadowInk || "rgba(0,0,0,.12)"};--demobadgeInk:${o.demobadgeInk || "var(--muted)"};--trustInk:${o.trustInk || "var(--muted)"};--faqInk:${o.faqInk || "var(--ink)"};--stickyBg:${o.stickyBg || "#ffffff"};`;
  const font = { key: o.font, label: picked.family, href: fontHref(picked), family: `"${picked.family}"`, script: picked.arabic ? "ar" : "la" } as const;
  const off = discountPercent(facts.price, facts.wasPrice);
  // The clock runs off one reading of the merchant's date, so the hero and the offer block can never
  // disagree about whether the offer has ended.
  const endsAt = toIsoDate(o.offerEndsAt);
  const pick = (list: string[], i: number): string => list[((i % list.length) + list.length) % list.length] ?? "";
  const dropped = new Set<string>();
  const clean = (t: string): string => cleanText(t, dropped);
  const ctas = (copy.ctas.length ? copy.ctas : [pick(bank.cta, o.ctaIndex)]).map((c) => clean(c));
  // One primary action, one wording: the same button repeated is what a shopper learns to press.
  const cta = (_i: number): string => esc(ctas[0]!);
  // The submit label: the merchant's own words when she wrote any, the CTA bank's otherwise. It is
  // the button that sends the form and nothing else — the header link and the sticky bar are the
  // page's own call to action, and renaming the submit must not rename them.
  const submitLabel = (T("form.submit") || "").trim() || pick(bank.cta, o.ctaIndex);
  // What the store says it has. `null` means the page states no count, and the field stays uncapped
  // rather than inventing a limit; a number caps the field, and zero disables the order entirely.
  const stockLeft = typeof facts.stock === "number" && Number.isFinite(facts.stock) ? Math.max(0, Math.floor(facts.stock)) : null;
  const soldOut = stockLeft === 0;
  const headerCta = esc(pick(bank.cta, o.ctaIndex));
  const headline = clean(pick(bank.headline, o.headlineIndex));
  const subhead = clean(pick(bank.subhead, o.subheadIndex));
  const trust = (facts.trust.length ? facts.trust : [pick(bank.trust, o.trustIndex)]).map((t) => clean(t));
  const heroIndex = Math.max(0, Math.min((o.heroImage ?? 0), Math.max(facts.images.length - 1, 0)));
  const hero = facts.images[heroIndex];
  const gallery = facts.images.filter((_, i) => i !== heroIndex).slice(0, 4);
  // The page's own copies of a photo come first: the browser that uploaded it made a 480 and an 800,
  // and the phone downloads the small one instead of a 1600 it cannot show. Demo photography ships at
  // its own three widths; a photo with neither keeps one source exactly as it did before.
  const srcSet = (src: string): string => {
    const sizes = ` sizes="(max-width:760px) 92vw, (max-width:1100px) 90vw, 1000px"`;
    const variants = facts.imageVariants?.[src];
    if (variants) {
      const parts: string[] = [];
      if (variants["480"]) parts.push(`${esc(variants["480"])} 480w`);
      if (variants["800"]) parts.push(`${esc(variants["800"])} 800w`);
      if (parts.length) {
        parts.push(`${esc(src)} 1600w`);
        return ` srcset="${parts.join(", ")}"${sizes}`;
      }
    }
    const match = src.match(/^(\/demo\/[a-z0-9-]+)\.jpg$/i);
    if (!match) return "";
    const base = match[1] ?? "";
    return ` srcset="${base}-480.jpg 480w, ${base}-800.jpg 800w, ${src} 1200w"${sizes}`;
  };
  // A photo's own description when the merchant wrote one, the product's name when she did not: an
  // empty alt is a photo a screen reader announces as "image".
  const altOf = (src: string): string => String(facts.imageAlt?.[src] ?? "").trim() || facts.name;
  const showRating = o.showRating !== false;
  // The upsell block is the merchant's own second product: a name, a price she states and a link.
  // Missing any of the name or a safe link means no block at all — the page never guesses what else
  // the shop sells, and a `javascript:` link is not a link.
  // A picked product wins over the typed lines, and an unavailable one prints nothing: the page never
  // sells at a price the shop does not state.
  const upsellPick = pickUpsell(o.upsellProduct, o.products);
  const upsellName = upsellPick.state === "picked" ? upsellPick.name : upsellPick.state === "manual" ? String(o.upsellName ?? "").trim() : "";
  const upsellPrice =
    upsellPick.state === "picked"
      ? upsellPick.price === null
        ? ""
        : money(upsellPick.price, facts.currency)
      : upsellPick.state === "manual"
        ? String(o.upsellPrice ?? "").trim()
        : "";
  const rawUpsellHref = upsellPick.state === "picked" ? upsellPick.href : upsellPick.state === "manual" ? String(o.upsellHref ?? "").trim() : "";
  const upsellHref = /^(https?:\/\/|\/)/i.test(rawUpsellHref) ? rawUpsellHref : "";
  // The comparison table: one row per way to buy, the single piece first. Every number is the store's
  // own price divided by its own quantity — nothing is compared against a product we do not have, and
  // one row on its own is not a comparison, so the block disappears rather than printing a table of one.
  const compareRows: Array<{ label: string; qty: number; price: number }> = [];
  if (o.showSinglePiece !== false && Number.isFinite(facts.price) && facts.price > 0) compareRows.push({ label: T("compare.single"), qty: 1, price: facts.price });
  for (const bundle of facts.bundles) if (bundle.qty > 0 && Number.isFinite(bundle.price) && bundle.price > 0) compareRows.push({ label: bundle.label, qty: bundle.qty, price: bundle.price });
  // One row per quantity. A store can list the same piece count twice — two bundles of one piece, or a
  // one-piece bundle beside the product's own price — and the table would print the same line twice,
  // which reads like a mistake in the shop's own offer. The cheaper of the two wins, because that is
  // the one a buyer would be allowed to pick.
  const byQty = new Map<number, { label: string; qty: number; price: number }>();
  for (const row of compareRows) {
    const seen = byQty.get(row.qty);
    if (!seen || row.price < seen.price) byQty.set(row.qty, row);
  }
  const compareFinal = [...byQty.values()].sort((a, b) => a.qty - b.qty);
  const compareSection = compareFinal.length >= 2
    ? `<section class="compareblock"><h2>${esc(T("compare.title"))}</h2>
  <table class="cmp"><thead><tr><th>${esc(T("compare.package"))}</th><th>${esc(T("compare.unit_head"))}</th></tr></thead><tbody>${compareFinal
    .map((row) => {
      // The unit price in the comparison table, to the piastre: rounding it to the pound printed a
      // number the customer could not reproduce from the package price beside it.
      const unit = roundMoney(row.price / row.qty);
      const saved = Math.max(0, Math.round(((facts.price * row.qty - row.price) / (facts.price * row.qty)) * 100));
      const cell = o.compareColumn === "discount" ? (row.qty === 1 || !saved ? T("compare.none") : `${saved}%`) : `${money(unit, facts.currency)}`;
      return `<tr${row.qty === 1 ? ' class="one"' : ""}><td>${esc(row.label)}</td><td>${esc(cell)}</td></tr>`;
    })
    .join("")}</tbody></table></section>`
    : "";

  const bundleOptions = facts.bundles
    .map((b, i) => `<option value="${esc(String(b.price))}" ${i === 0 ? "selected" : ""}>${esc(b.label)} — ${esc(money(b.price, facts.currency))}</option>`)
    .join("");
  const bundleCards = facts.bundles
    .map(
      (b, i) =>
        `<label class="bundlecard"><input type="radio" name="bundle" value="${esc(String(b.price))}" ${i === 0 ? "checked" : ""}><span><b>${esc(b.label)}</b><em>${esc(money(b.price, facts.currency))}</em></span></label>`,
    )
    .join("");

  // The quantity box opens on the page's own floor and stops at its own ceiling, and the stock count,
  // when there is one, is still the tighter of the two.
  const qtyMin = Math.max(1, Math.floor(Number(o.minQty ?? 1)) || 1);
  const qtyMax = o.maxQty !== undefined && Number.isFinite(Number(o.maxQty))
    ? Math.min(Math.floor(Number(o.maxQty)), stockLeft === null ? Number.POSITIVE_INFINITY : stockLeft)
    : stockLeft;
  const fields = {
    name: `<label>${esc(T("form.name"))}<input name="name" required autocomplete="name" aria-describedby="err-name"><small class="err" id="err-name" data-err="name" hidden></small></label>`,
    phone: `<label>${esc(T("form.phone"))}<input name="phone" type="tel" required inputmode="numeric" pattern="[0-9]*" autocomplete="tel" placeholder="01xxxxxxxxx" aria-describedby="err-phone"><small class="err" id="err-phone" data-err="phone" hidden></small></label>`,
    gov: `<label>${esc(T("form.gov"))}<select name="governorate" required aria-describedby="err-gov"><option value="">${esc(T("form.gov_placeholder"))}</option>${SHIPPING.map(([g]) => `<option value="${esc(g)}">${esc(g)}</option>`).join("")}</select><small class="err" id="err-gov" data-err="gov" hidden></small></label>`,
    // The field is capped by the stock the store states, not by a number in the template. A page that
    // let a shopper ask for 99 of five is a page that takes an order the shop cannot deliver — the
    // server refuses it, and the shopper finds out after typing her address. Zero stock is said out
    // loud instead of being discovered at checkout.
    qty: soldOut
      ? `<label>${esc(T("form.qty"))}<input name="qty" type="number" min="1" value="1" disabled aria-describedby="err-qty"><small class="err" id="err-qty" data-err="qty">${esc(T("form.sold_out") || "مش متاح دلوقتي")}</small></label>`
      : `<label>${esc(T("form.qty"))}<input name="qty" type="number" min="${qtyMin}"${qtyMax === null ? "" : ` max="${qtyMax}"`} step="1" value="${qtyMin}" inputmode="numeric" required aria-describedby="err-qty"><small class="err" id="err-qty" data-err="qty" hidden></small></label>`,
    notes: `<label>${esc(T("form.notes"))}<textarea name="notes" rows="2"></textarea></label>`,
    address: o.askAddress === false ? "" : `<label>${esc(T("form.address"))}<textarea name="address" rows="2" required aria-describedby="err-address"></textarea><small class="err" id="err-address" data-err="address" hidden></small></label>`,
  };
  // A box that takes a code in a shop with no working code is an invitation to a dead end: the shopper
  // types one, the order comes back refused, and the page promised a discount it never had. The
  // publisher knows whether any code is live and says so; when it does not say, the box stays as it was.
  const couponField = o.hasActiveCoupon === false
    ? ""
    : `<label>${esc(T("form.coupon"))}<input name="coupon" placeholder="${esc(T("form.coupon_placeholder"))}"></label>`;
  const totalRow = `<div class="ship"><span>${esc(T("form.shipping"))}</span><span id="ship">${esc(T("form.ship_unknown"))}</span></div><div class="total"><span>${esc(T("form.total"))}</span><span id="total">${esc(money(facts.price, facts.currency))}</span></div>`;

  let formBody = "";
  if (o.checkout === "bundleTop") {
    // The bundle-first shape puts the choices on top, but the form still needs the one control that
    // sends it: a form whose button lives only in another variant is a form nobody can submit.
    formBody = `<div class="bundles">${bundleCards}</div>${totalRow}${fields.name}${fields.phone}${fields.gov}${fields.address}${fields.qty}${fields.notes}<button class="btn wide" type="submit"${soldOut ? " disabled" : ""}>${soldOut ? esc(T("form.sold_out") || "مش متاح دلوقتي") : esc(submitLabel)}</button>`;
  } else if (o.checkout === "two") {
    formBody = `<fieldset class="step" id="step1"><legend>${esc(T("form.step1"))}</legend>${fields.name}${fields.phone}<button class="btn" type="button" id="next">${esc(T("form.next"))}</button></fieldset>
      <fieldset class="step" id="step2" hidden><legend>${esc(T("form.step2"))}</legend>${fields.gov}${fields.address}<label>${esc(T("form.bundle"))}<select name="bundle" id="bundle">${bundleOptions}</select></label>${totalRow}<p class="summary" id="summary"></p><button class="btn" type="submit"${soldOut ? " disabled" : ""}>${soldOut ? esc(T("form.sold_out") || "مش متاح دلوقتي") : esc(submitLabel)}</button></fieldset>`;
  } else if (o.checkout === "coupon") {
    formBody = `${fields.name}${fields.phone}${fields.gov}${fields.address}${fields.qty}${fields.notes}<label>${esc(T("form.bundle"))}<select name="bundle" id="bundle">${bundleOptions}</select></label>${couponField}${totalRow}<button class="btn" type="submit"${soldOut ? " disabled" : ""}>${soldOut ? esc(T("form.sold_out") || "مش متاح دلوقتي") : esc(submitLabel)}</button>`;
  } else {
    formBody = `${fields.name}${fields.phone}${fields.gov}${fields.address}${fields.qty}${fields.notes}<label>${esc(T("form.bundle"))}<select name="bundle" id="bundle">${bundleOptions}</select></label>${totalRow}<button class="btn" type="submit"${soldOut ? " disabled" : ""}>${soldOut ? esc(T("form.sold_out") || "مش متاح دلوقتي") : esc(submitLabel)}</button>`;
  }

  // A policy line the store does not state is dropped, not printed empty: a product without a
  // warranty used to reach `.replace` as null and take the whole page down with it.
  const policyLines = [
    T("header.shipping_line"),
    T("header.delivery_line"),
    T("header.cod_line"),
    T("header.return_line"),
    facts.warranty,
  ].filter((line): line is string => typeof line === "string" && line.trim().length > 0);
  const policySection =
    o.policy === "accordion"
      ? `<section><h2>${esc(T("shipping.policy_title"))}</h2>${policyLines.map((l, i) => `<details class="faq"${i === 0 ? " open" : ""}><summary>${esc(l.replace(/\.$/, ""))}</summary><p>${esc(l)}</p></details>`).join("")}</section>`
      : o.policy === "aside"
        ? `<section><h2>${esc(T("shipping.policy_title_alt"))}</h2><ul class="trust">${policyLines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></section>`
        : "";

  // Every block carries its own name into the page, so the editor can say which block the pointer is
  // on and hand that block only the controls that move it. The name is the section key the order
  // list already uses, so a section added to the page cannot arrive here without one.
  const withBlock = (key: string, html: string): string => html.replace("<section", `<section data-block="${key}"`);
  const galleryClass = `gallery g-${o.gallery}`;
  const rule = (selector: string, size?: number, weight?: string, color?: string): string => {
    // The size the merchant picks is a ceiling, never a width: on a narrow phone it gives way.
    const parts = [size ? `font-size:min(${size}px,9vw)` : "", weight ? `font-weight:${weight}` : "", color ? `color:${color}` : ""].filter(Boolean);
    return parts.length ? `${selector}{${parts.join(";")}}` : "";
  };
  // One list, so an element added to the editor cannot be missing here: the selector travels with
  // the element, and the option key is `${key}Size` / `${key}Weight` / the element's colour key.
  const typeCss = TYPE_ELEMENTS.map((element) => {
    const size = o[`${element.key}Size` as keyof RenderOptions] as number | undefined;
    const weight = o[`${element.key}Weight` as keyof RenderOptions] as string | undefined;
    const colorKey = (element.colorKey ?? `${element.key}Color`) as keyof RenderOptions;
    const color = o[colorKey] as string | undefined;
    return rule(element.selector, size, weight, color);
  }).filter(Boolean).join("\n");

  // "How to use it" is the merchant's text, one step per line. Empty means the block does not ship:
  // no invented steps, no invented numbers.
  const howto = String(T("details.howto") ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 6);
  // A real clip, loaded only when it is on screen: muted, inline, looping, with a still poster as the
  // floor. Reduced motion keeps the poster; a browser that refuses autoplay also keeps the poster.
  const videoSection = o.video
    ? `<section class="clip${o.videoLayout === "split" ? " clip-split" : ""}"><div class="clipcopy"><h2>${esc(T("video.title"))}</h2>
  <p class="sub">${esc(T("video.line"))}</p></div>
  <div class="clipbox" id="clipbox">
    <img class="clipposter" src="${esc(o.videoPoster ?? o.video)}" alt="${esc(facts.name)}" loading="lazy" decoding="async">
    <video class="clipvideo" id="clipvideo" data-src="${esc(o.video)}" poster="${esc(o.videoPoster ?? "")}" muted loop playsinline preload="none" aria-label="${esc(T("video.title"))}"></video>
    <span class="clipbadge">${esc(T("video.badge"))}</span>
  </div>
</section>
<script>
(function(){
  var box=document.getElementById("clipbox"), vid=document.getElementById("clipvideo");
  if(!box||!vid) return;
  var reduce=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(reduce){ vid.remove(); return; }
  var started=false;
  function start(){
    if(started) return; started=true;
    vid.src=vid.getAttribute("data-src");
    vid.play().then(function(){ vid.classList.add("is-on"); }).catch(function(){ vid.remove(); });
  }
  if("IntersectionObserver" in window){
    var io=new IntersectionObserver(function(entries){ entries.forEach(function(e){ if(e.isIntersecting){ start(); io.disconnect(); } }); },{rootMargin:"200px"});
    io.observe(box);
  } else { start(); }
})();
</script>`
    : "";

  // The description's own blocks. Each one carries the words it prints, and a block with nothing to
  // say is dropped before any shape is chosen: an empty tab is a dead end the shopper opens and closes,
  // and an empty accordion row is the same. The words are the merchant's, the list is the store's.
  const detailParts: Array<{ key: string; title: string; body: string }> = [];
  if (copy.benefits.length) {
    detailParts.push({
      key: "what",
      title: T("details.what_title"),
      body: `<div class="dcards">${copy.benefits.slice(0, 6).map((b, i) => `<div class="dcard"><span class="dnum">${String(i + 1).padStart(2, "0")}</span><p>${esc(clean(b))}</p></div>`).join("")}</div>`,
    });
  }
  if (howto.length) {
    detailParts.push({ key: "how", title: T("details.how_title"), body: `<ol class="dsteps">${howto.map((line) => `<li>${esc(line)}</li>`).join("")}</ol>` });
  }
  if (facts.inBox.length) {
    detailParts.push({ key: "box", title: T("details.box_title"), body: `<ul class="dlist">${facts.inBox.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` });
  }
  const warrantyLines = [T("header.return_line"), T("header.cod_line")].filter((line) => line.trim().length > 0);
  if ((facts.warranty ?? "").trim().length > 0 || warrantyLines.length) {
    detailParts.push({
      key: "warranty",
      title: T("details.warranty_title"),
      body: `${(facts.warranty ?? "").trim() ? `<p style="margin:0 0 6px">${esc(facts.warranty)}</p>` : ""}${warrantyLines.length ? `<ul class="dlist">${warrantyLines.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>` : ""}`,
    });
  }
  // Three shapes over the same blocks. The stacked one is the page as it ships, byte for byte; the
  // other two are the same content in a shape that keeps a long description readable on a phone.
  const detailShapes = (ctaLine: string): string => {
    // A page whose store gave nothing to describe gets no section at all: an empty tab strip is the
    // same dead end as an empty tab, only louder.
    if (!detailParts.length) return "";
    if (o.descLayout === "accordion") {
      return `<section class="details"><h2>${esc(T("features.title", { name: facts.name }))}</h2>
${detailParts.map((part, index) => `  <details class="dblock"${index === 0 ? " open" : ""}><summary>${esc(part.title)}</summary>${part.body}</details>`).join("\n")}
${ctaLine}
</section>`;
    }
    if (o.descLayout === "tabs") {
      const tabs = detailParts
        .map((part, index) => `<button type="button" role="tab" id="dtab-${part.key}" aria-controls="dpanel-${part.key}" aria-selected="${index === 0 ? "true" : "false"}" tabindex="${index === 0 ? "0" : "-1"}">${esc(part.title)}</button>`)
        .join("");
      const panels = detailParts
        // `part.body` مش HTML جاي من التاجر: كل سطر جواه اتبنى فوق بـ`esc()`.
        // nosemgrep: javascript.express.security.injection.raw-html-format.raw-html-format
        .map((part, index) => `<div class="dpanel" role="tabpanel" id="dpanel-${part.key}" aria-labelledby="dtab-${part.key}"${index === 0 ? "" : " hidden"}>${part.body}</div>`)
        .join("");
      return `<section class="details"><h2>${esc(T("features.title", { name: facts.name }))}</h2>
  <div class="dtabs" role="tablist" aria-label="${esc(T("features.title", { name: facts.name }))}">${tabs}</div>
  ${panels}
${ctaLine}
<script>
(function(){
  var list=document.querySelector(".details .dtabs"); if(!list) return;
  var tabs=[].slice.call(list.querySelectorAll('[role="tab"]'));
  function pick(tab){
    tabs.forEach(function(t){
      var on=t===tab;
      t.setAttribute("aria-selected",on?"true":"false");
      t.setAttribute("tabindex",on?"0":"-1");
      var panel=document.getElementById(t.getAttribute("aria-controls"));
      if(panel) panel.hidden=!on;
    });
  }
  tabs.forEach(function(tab,index){
    tab.addEventListener("click",function(){ pick(tab); });
    tab.addEventListener("keydown",function(e){
      var step=e.key==="ArrowLeft"||e.key==="ArrowUp"?-1:e.key==="ArrowRight"||e.key==="ArrowDown"?1:0;
      if(!step) return;
      e.preventDefault();
      var next=tabs[(index+step+tabs.length)%tabs.length];
      if(next){ next.focus(); pick(next); }
    });
  });
})();
</script>
</section>`;
    }
    return "";
  };

  // The same builders, callable twice: a copied section renders with its own options, and the page
  // keeps the original. The parameter shadows the outer `o` on purpose — every builder already reads
  // `o`, so one function is all that separates a section from a copy of it.
  // The store's own products, as the route read them from the store's table. A card with no price
  // prints no price rather than a made-up one, and a product that left the store is not printed.
  const SAFE_HREF = /^(https?:\/\/|\/)/i;
  const productCards = (): Array<{ name: string; href: string; price: string; image: string }> => {
    const rows = (o.products ?? []).filter((row) => row.active && row.name && row.productUrl);
    return rows.map((row) => {
      const amount = row.displayedPrice ?? row.salePrice ?? row.price;
      const price = amount && amount > 0 ? `${Math.round(amount).toLocaleString("en-US")} ${row.currency ?? ""}`.trim() : "";
      const image = row.imageUrl
        ? `<img src="${esc(row.imageUrl)}" alt="${esc(row.name)}" loading="lazy" decoding="async">`
        : "";
      return { name: row.name, href: row.productUrl, price, image };
    });
  };

  const buildSections = (o: RenderOptions): Record<SectionKey, string> => ({
    hero: (() => {
      const html = `<section class="hero${o.hero === "full" ? " hero-full" : ""}${o.hero === "stacked" ? " hero-stacked" : ""}${o.hero === "overlay" ? " hero-overlay" : ""}${o.hero === "none" ? " hero-none" : ""}">
  <div class="hero-media">
    ${(() => {
      const shots = [hero, ...gallery].filter(Boolean).slice(0, 4) as string[];
      // The clip she already gave the page can also stand in the gallery: a shopper who never scrolls
      // to the video section still sees the product move. It is the same clip, in one more place.
      const clip = o.video && o.galleryVideo !== "off" ? String(o.video) : "";
      const tiles: Array<{ src: string; clip: boolean }> = shots.map((src) => ({ src, clip: false }));
      if (clip) tiles.splice(o.galleryVideo === "first" ? 0 : Math.min(1, tiles.length), 0, { src: clip, clip: true });
      if (tiles.length === 0) return "";
      if (tiles.length === 1) {
        const only = tiles[0]!;
        return only.clip
          ? `<video class="hero-clip" src="${esc(only.src)}"${o.videoPoster ? ` poster="${esc(o.videoPoster)}"` : ""} muted loop playsinline autoplay preload="metadata" aria-label="${esc(facts.name)}"></video>`
          : `<img src="${esc(only.src)}"${srcSet(only.src)} alt="${esc(altOf(only.src))}" width="480" height="480" fetchpriority="high">`;
      }
      const captions = [esc(trust[0] ?? ""), esc(trust[1] ?? trust[0] ?? ""), esc(trust[2] ?? trust[1] ?? ""), esc(trust[0] ?? "")];
      const inner = (tile: { src: string; clip: boolean }, index: number, first: boolean): string =>
        tile.clip
          ? `<video src="${esc(tile.src)}"${o.videoPoster ? ` poster="${esc(o.videoPoster)}"` : ""} muted loop playsinline autoplay preload="metadata" aria-label="${esc(facts.name)}"></video>`
          : `<img src="${esc(tile.src)}"${srcSet(tile.src)} alt="${esc(altOf(tile.src))}" width="480" height="480" ${first ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
      const slides = tiles
        .map((tile, index) => `<figure class="slide${index === 0 ? " is-on" : ""}">${inner(tile, index, index === 0)}<figcaption>${captions[index] ?? ""}</figcaption></figure>`)
        .join("");
      const dots = tiles.map((_, index) => `<button type="button" class="dot${index === 0 ? " is-on" : ""}" data-i="${index}" aria-label="${esc(T("hero.slide", { n: index + 1 }))}"></button>`).join("");
      // The gallery shape the merchant picked: the slider is the default, a grid and one big image
      // are the two shapes the same control names. Nothing is invented — same images, three shapes.
      if (o.gallery === "grid") {
        return `<div class="${galleryClass}">${tiles.map((tile, index) => inner(tile, index, false)).join("")}</div>`;
      }
      if (o.gallery === "large") {
        const [big, ...rest] = tiles;
        return `<div class="hero-big">${big ? inner(big, 0, true) : ""}</div><div class="${galleryClass}">${rest.map((tile, index) => inner(tile, index + 1, false)).join("")}</div>`;
      }
      return `<div class="slider" id="heroSlider" data-auto="5000">
      <div class="slides">${slides}</div>
      <button type="button" class="snav prev" aria-label="${esc(T("hero.prev"))}">‹</button>
      <button type="button" class="snav next" aria-label="${esc(T("hero.next"))}">›</button>
      <div class="dots">${dots}</div>
    </div>`;
    })()}
  </div>
  <div class="hero-copy">
    <h1>${esc(headline)}</h1>
    <p class="sub">${esc(subhead)}</p>
    ${facts.price ? `<div class="price"><span class="now">${esc(money(facts.price, facts.currency))}</span>${o.showWasPrice === true && facts.wasPrice && Number(facts.wasPrice) > Number(facts.price) ? `<span class="was">${esc(money(facts.wasPrice, facts.currency))}</span>` : ""}${off > 0 && o.showWasPrice === true && o.showBadge !== false ? `<span class="off">خصم <bdi dir="ltr">${off}%</bdi></span>` : ""}</div>` : ""}
    ${facts.rating && showRating ? `<div class="rating">${esc(T("hero.rating", { value: facts.rating.value, count: facts.rating.count }))}</div>` : ""}
    ${o.showStock !== false && typeof facts.stock === "number" && facts.stock > 0 ? `<div class="stock">${esc(T("hero.stock", { stock: facts.stock }))}</div>` : ""}
    ${o.showCountdown !== false && endsAt && new Date(endsAt).getTime() > Date.now() ? `<div class="countdown" id="cd" data-end="${esc(endsAt)}"><div><b>--</b><span>يوم</span></div><div><b>--</b><span>ساعة</span></div><div><b>--</b><span>دقيقة</span></div><div><b>--</b><span>ثانية</span></div></div>` : ""}
    <a class="btn" href="#order">${cta(1)}</a>
  </div>
</section>
${o.showTrustLine === false ? "" : `<p class="trustline hero-trust">${esc(trust.slice(0, 3).join(" · "))}</p>`}</section>`;
      // A hero with no picture ships no picture: the images are left out of the page instead of hidden
      // behind a rule the browser would still download them for.
      return o.hero === "none" ? html.replace(/<div class="hero-media">[\s\S]*?(?=<div class="hero-copy">)/, "") : html;
    })(),
    features: (() => {
      const ctaLine = o.cta === "repeated" ? `<p style="margin-top:14px"><a class="btn" href="#order">${cta(2)}</a></p>` : "";
      // Two shapes of the same blocks; anything else is the page as it ships, byte for byte.
      if (o.descLayout === "accordion" || o.descLayout === "tabs") return detailShapes(ctaLine);
      return `<section class="details"><h2>${esc(T("features.title", { name: facts.name }))}</h2>
  ${copy.benefits.length ? `<div class="dblock"><h3>${esc(T("details.what_title"))}</h3>
    <div class="dcards">${copy.benefits.slice(0, 6).map((b, i) => `<div class="dcard"><span class="dnum">${String(i + 1).padStart(2, "0")}</span><p>${esc(clean(b))}</p></div>`).join("")}</div>
  </div>` : ""}
  ${howto.length ? `<div class="dblock"><h3>${esc(T("details.how_title"))}</h3><ol class="dsteps">${howto.map((line) => `<li>${esc(line)}</li>`).join("")}</ol></div>` : ""}
  ${facts.inBox.length ? `<div class="dblock"><h3>${esc(T("details.box_title"))}</h3><ul class="dlist">${facts.inBox.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>` : ""}
  ${(facts.warranty ?? "").trim() || warrantyLines.length ? `<div class="dblock"><h3>${esc(T("details.warranty_title"))}</h3>${(facts.warranty ?? "").trim() ? `<p style="margin:0 0 6px">${esc(facts.warranty)}</p>` : ""}${warrantyLines.length ? `<ul class="dlist">${warrantyLines.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>` : ""}</div>` : ""}
  ${o.cta === "repeated" ? `<p style="margin-top:14px"><a class="btn" href="#order">${cta(2)}</a></p>` : ""}
</section>`;
    })(),
    categories: (() => {
      const rows = String(o.categoriesText ?? "")
        .split(/\n/)
        .map((row) => row.split("|").map((part) => part.trim()))
        .filter((parts) => (parts[0] ?? "") !== "");
      if (!rows.length) return "";
      const tiles = rows
        .map((parts) => {
          const [name = "", image = "", href = ""] = parts;
          const inner = `${image ? `<img src="${esc(image)}" alt="${esc(name)}" loading="lazy" decoding="async">` : ""}<span class="cat-name">${esc(name)}</span>`;
          return SAFE_HREF.test(href)
            ? `<a class="cat-tile" href="${esc(href)}" rel="nofollow">${inner}</a>`
            : `<div class="cat-tile">${inner}</div>`;
        })
        .join("");
      return `<section class="categoriesblock"><div class="cat-grid">${tiles}</div></section>`;
    })(),
    products: (() => {
      const cards = productCards();
      if (!cards.length) return "";
      const title = String(o.productsTitle ?? "").trim();
      return `<section class="productsgrid">${title ? `<h2>${esc(title)}</h2>` : ""}<div class="pg-grid">${cards
        .map((card) => `<a class="pg-card" href="${esc(card.href)}" rel="nofollow">${card.image}<span class="pg-name">${esc(card.name)}</span>${card.price ? `<span class="pg-price">${esc(card.price)}</span>` : ""}</a>`)
        .join("")}</div></section>`;
    })(),
    productList: (() => {
      const cards = productCards();
      if (!cards.length) return "";
      const title = String(o.productsTitle ?? "").trim();
      return `<section class="productslist">${title ? `<h2>${esc(title)}</h2>` : ""}<div class="pl-rows">${cards
        .map((card) => `<a class="pl-row" href="${esc(card.href)}" rel="nofollow"><span class="pl-thumb">${card.image}</span><span class="pl-name">${esc(card.name)}</span>${card.price ? `<span class="pl-price">${esc(card.price)}</span>` : ""}</a>`)
        .join("")}</div></section>`;
    })(),
    featured: (() => {
      const cards = productCards().slice(0, 3);
      if (!cards.length) return "";
      const title = String(o.productsTitle ?? "").trim();
      return `<section class="productsfeatured">${title ? `<h2>${esc(title)}</h2>` : ""}<div class="pf-row">${cards
        .map((card) => `<a class="pf-card" href="${esc(card.href)}" rel="nofollow">${card.image}<span class="pg-name">${esc(card.name)}</span>${card.price ? `<span class="pg-price">${esc(card.price)}</span>` : ""}</a>`)
        .join("")}</div></section>`;
    })(),
    html: (() => {
      const raw = String(o.htmlCode ?? "").trim();
      if (!raw) return "";
      // The same cleaning the API route uses: one function, so a preview and a published page can
      // never disagree about what is allowed through.
      const { html } = sanitizeHtml(raw);
      if (!html.trim()) return "";
      return `<section class="htmlblock"><div class="wrap">${html}</div></section>`;
    })(),
    slider: (() => {
      const typed = String(o.sliderUrls ?? "")
        .split(/\n|,/)
        .map((row) => row.trim())
        .filter(Boolean);
      const shots = typed.length ? typed : facts.images.filter(Boolean);
      if (!shots.length) return "";
      const captions = String(o.sliderCaptions ?? "")
        .split(/\n/)
        .map((row) => row.trim());
      const slides = shots
        .map((src, i) => {
          const caption = captions[i] ? `<figcaption>${esc(captions[i]!)}</figcaption>` : "";
          return `<figure class="ss"><img src="${esc(src)}" alt="${esc(altOf(src))}" loading="${i === 0 ? "eager" : "lazy"}" decoding="async">${caption}</figure>`;
        })
        .join("");
      // Native scroll with snap: a phone swipes it, a desktop scrolls it, and no script is needed to
      // make it move — which is also why it cannot break on a page that ships without JS.
      return `<section class="sliderblock"><div class="ss-track" role="region" aria-label="معرض الصور" tabindex="0">${slides}</div></section>`;
    })(),
    image: (() => {
      const src = String(o.imageUrl ?? "").trim();
      // No picture, no block: an empty frame on a live page is a hole, not a section.
      if (!src) return "";
      const caption = String(o.imageCaption ?? "").trim();
      const alt = String(o.imageAlt ?? "").trim() || facts.name;
      return `<section class="imageblock"><div class="wrap"><figure><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async">${caption ? `<figcaption>${esc(caption)}</figcaption>` : ""}</figure></div></section>`;
    })(),
    text: (() => {
      const title = String(o.textTitle ?? "").trim();
      const body = String(o.textBody ?? "").trim();
      // An empty block is no block: a section with nothing in it is a hole in the page, not a section.
      if (!title && !body) return "";
      const paras = body
        .split(/\n\s*\n/)
        .map((para) => para.trim())
        .filter(Boolean)
        .map((para) => `<p>${esc(para).replace(/\n/g, "<br>")}</p>`)
        .join("");
      return `<section class="textblock"><div class="wrap">${title ? `<h2>${esc(title)}</h2>` : ""}${paras}</div></section>`;
    })(),
    box:
      o.boxLayout === "checklist"
        ? `<section><h2>${esc(T("features.box_title"))}</h2><ul class="boxlist">${facts.inBox.map((i) => `<li><span aria-hidden="true">✓</span>${esc(i)}</li>`).join("") || "<li>—</li>"}</ul>${trust.length ? `<p class="trustline">${esc(trust.join(" · "))}</p>` : ""}</section>`
        : `<section><h2>${esc(T("features.box_title"))}</h2><div class="compare">
  <div class="card"><strong>${esc(T("features.in_box"))}</strong><ul>${facts.inBox.map((i) => `<li>${esc(i)}</li>`).join("") || "<li>—</li>"}</ul></div>
  <div class="card"><strong>${esc(T("features.with_order"))}</strong><ul>${trust.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
</div></section>`,
    // The price, the strike-through and the clock in one block, right under the hero: a shopper who
    // came from an ad decides here. Every number is the store's own; the clock only exists when the
    // merchant set an end, and the stock line only when the store states a count.
    offer: (() => {
      // One price, three shapes: the number on its own, the number inside a card that carries the
      // discount as a badge, and the number beside what she saves. Same facts, three first screens.
      // The percentage is printed once per shape. In the card the badge carries it, so the struck
      // price behind it stays a plain price — the same "-46%" twice in one card reads like a page
      // that does not know what it already said.
      // A struck price and the badge that goes with it are the merchant's claim: they print only when she
      // turned the control on, and only when the number she stated is actually higher than what she charges.
      const struckOn = o.showWasPrice === true && Boolean(facts.wasPrice) && Number(facts.wasPrice) > Number(facts.price);
      const saved = struckOn ? (facts.wasPrice as number) - (facts.price as number) : 0;
      const now = `<div class="now">${esc(money(facts.price, facts.currency))}</div>`;
      const struck = struckOn ? `<div class="was">${esc(money(facts.wasPrice, facts.currency))}</div>` : "";
      const was = struckOn ? `<div class="was">${esc(money(facts.wasPrice, facts.currency))}${off > 0 ? ` <span class="off" dir="ltr">-${off}%</span>` : ""}</div>` : "";
      const stock = o.showStock !== false && typeof facts.stock === "number" && facts.stock > 0 ? `<div class="stock">${esc(T("hero.stock", { stock: facts.stock }))}</div>` : "";
      const clock =
        o.showCountdown !== false && endsAt && new Date(endsAt).getTime() > Date.now()
          ? `<div class="countdown" id="cd" data-end="${esc(endsAt)}"><div><b>--</b><span>يوم</span></div><div><b>--</b><span>ساعة</span></div><div><b>--</b><span>دقيقة</span></div><div><b>--</b><span>ثانية</span></div></div>`
          : "";
      const button = `<a class="cta" href="#order">${cta(0)}</a>`;
      if (o.offerLayout === "card") {
        return `<section id="offer"><div class="pricecard">${off > 0 ? `<span class="offbadge">خصم <bdi dir="ltr">${off}%</bdi></span>` : ""}
    <div class="pcmain">${now}${off > 0 ? struck : was}</div>
    <div class="pcside">${saved > 0 ? `<div class="savechip">توفير ${esc(money(saved, facts.currency))}</div>` : ""}${stock}${clock}${button}</div>
  </div></section>`;
      }
      if (o.offerLayout === "save") {
        return `<section id="offer"><div class="pricerow">${now}${was}${saved > 0 ? `<span class="savechip">وفّر ${esc(money(saved, facts.currency))}</span>` : ""}</div>
    ${clock}${stock}
    ${button}
  </section>`;
      }
      return `<section id="offer"><div class="pricebox">
    ${now}
    ${was}
    ${stock}
    ${clock}
    ${button}
  </div></section>`;
    })(),
    specs: (() => {
      const inBox = facts.inBox.length ? `<p class="trustline"><strong>اللي في العلبة:</strong> ${esc(facts.inBox.join(" · "))}</p>` : "";
      const table = `<table class="specs"><tbody>${facts.specs.map((s) => `<tr><td>${esc(s.label)}</td><td>${esc(s.value)}</td></tr>`).join("")}</tbody></table>`;
      // The same rows, two arrangements: a table to read down, or cards to scan across.
      const cards = `<div class="speccards">${facts.specs.map((s) => `<div class="speccard"><span>${esc(s.label)}</span><strong>${esc(s.value)}</strong></div>`).join("")}</div>`;
      return `<section><h2>${esc(T("features.specs_title"))}</h2>${o.specsLayout === "cards" ? cards : table}${inBox}</section>`;
    })(),
    proof:
      o.proof === "split"
        ? `<section><h2>${esc(T("proof.reviews_title"))}</h2><div class="proofsplit">
    <div class="card reviews"><div class="score">${facts.rating && facts.rating.count > 0 ? facts.rating.value : "—"}</div><div><div>${facts.rating && facts.rating.count > 0 ? `${"★".repeat(Math.round(facts.rating.value))}${"☆".repeat(5 - Math.round(facts.rating.value))}` : ""}</div><div style="color:var(--muted);font-size:14px">${facts.rating && facts.rating.count > 0 ? `${facts.rating.count} تقييمات على صفحة المنتج في المتجر` : esc(T("proof.empty"))}</div></div></div>
    <div class="card" style="font-size:18px;line-height:1.9">«${esc(clean(copy.benefits[0] ?? headline))}»</div>
  </div></section>`
        : o.proof === "quote"
        ? `<section><h2>${esc(T("proof.quote_title"))}</h2><div class="card" style="font-size:18px;line-height:1.9">«${esc(clean(copy.benefits[0] ?? headline))}»</div>${facts.rating && facts.rating.count > 0 ? `<p class="trustline">⭐ ${facts.rating.value} من ٥ · ${facts.rating.count} تقييمات على المتجر</p>` : `<p class="trustline" style="color:var(--muted)">${esc(T("proof.empty"))}</p>`}</section>`
        : facts.rating && showRating
          ? `<section><h2>${esc(T("proof.reviews_title"))}</h2><div class="card reviews"><div class="score">${facts.rating.value}</div><div><div>${"★".repeat(Math.round(facts.rating.value))}${"☆".repeat(5 - Math.round(facts.rating.value))}</div><div style="color:var(--muted);font-size:14px">${facts.rating.count} تقييمات على صفحة المنتج في المتجر — نفس التقييم، من غير أي نص مخترع.</div></div></div></section>`
          // A page with no review yet says nothing about reviews. It used to print an instruction to the
        // merchant — «القسم ده بيظهر لما يكون فيه تقييم حقيقي» — on the customer's screen, which tells
        // a shopper what the shop has not finished instead of what it sells.
        : "",
    // The offer line carries a price. On a page whose price is not confirmed there is no offer line
    // to print, so the section shows the trust lines and stops there.
    // The trust lines and the shipping policy are the same promises told twice: «الدفع عند الاستلام»
    // appeared in both lists, one under the other, and a page that repeats itself reads as a page with
    // nothing to say. A line the policy section already printed is not printed again here; if nothing
    // is left and there is no offer line, the section is not drawn at all.
    trust: (() => {
      const alreadySaid = new Set(policyLines.map((l) => l.trim().replace(/\.$/, "")));
      const shown = trust.filter((t) => !alreadySaid.has(t.trim().replace(/\.$/, "")));
      const list = shown.length
        ? o.trustLayout === "grid"
          ? `<ul class="trustgrid">${shown.map((t) => `<li><span aria-hidden="true">✓</span>${esc(t)}</li>`).join("")}</ul>`
          : `<ul class="trust">${shown.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`
        : "";
      const offer = facts.price ? `<p class="trustline">${esc(pick(bank.offer, o.offerIndex))}</p>` : "";
      return list || offer ? `<section><h2>${esc(T("proof.trust_title"))}</h2>${list}${offer}</section>` : "";
    })(),
    order: `<section id="order"><h2>${esc(T("form.order_title", { name: facts.name }))}</h2>
  <form class="order" id="order-form" novalidate data-checkout="${o.checkout}">
    ${formBody}
    <p class="msg" id="order-msg" hidden></p>
    <p class="trustline">${facts.cod ? esc(T("form.cod_note")) : ""}${facts.freeShipping ? esc(T("form.free_shipping")) : ""}</p>
  </form></section>`,
    faq: `<section><h2>${esc(T("faq.title"))}</h2>${
      o.faq === "accordion"
        ? copy.faqs.slice(0, 6).map((f, i) => `<details class="faq"${i === 0 ? " open" : ""}><summary>${esc(clean(f.q))}</summary><p>${esc(clean(f.a))}</p></details>`).join("")
        : o.faq === "numbered"
        ? `<ol class="faqnum">${copy.faqs.slice(0, 6).map((f) => `<li><strong>${esc(clean(f.q))}</strong><p>${esc(clean(f.a))}</p></li>`).join("")}</ol>`
        : `<div class="cards">${copy.faqs.slice(0, 6).map((f) => `<div class="card"><strong>${esc(clean(f.q))}</strong><p style="margin:6px 0 0;color:var(--muted)">${esc(clean(f.a))}</p></div>`).join("")}</div>`
    }</section>`,
    policy: policySection,
    video: videoSection,
    compare: compareSection,
    upsell: upsellName && upsellHref
      ? `<section class="upsell"><h2>${esc(T("upsell.title"))}</h2>
  <div class="upcard"><div class="upcopy"><strong>${esc(upsellName)}</strong>${upsellPrice ? `<span class="upprice">${esc(upsellPrice)}</span>` : ""}</div>
  <a class="btn" href="${esc(upsellHref)}" rel="nofollow">${esc(T("upsell.cta"))}</a></div>
</section>`
      : "",
  });
  const sections = buildSections(o);

  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(facts.name)}${facts.price ? ` — ${esc(money(facts.price, facts.currency))}` : ""}${facts.price && facts.wasPrice ? ` بدل ${esc(money(facts.wasPrice, facts.currency))}` : ""}</title>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?${font.href}&display=swap">
<link href="https://fonts.googleapis.com/css2?${font.href}&display=swap" rel="stylesheet">
<link rel="preload" as="font" type="font/woff2" href="/fonts/plex-arabic-arabic-400.woff2" crossorigin>
<meta name="description" content="${esc(subhead || facts.name)}">
<style>
${fontFacesCss()}
:root{--bg:${palette.bg};--ink:${palette.ink};--accent:${palette.accent};--badge:${palette.badge};${skin.vars}${colorVars}--btn:${BTN_HEIGHT[o.buttonSize]};--btnr:${BTN_RADIUS[o.buttonRadius]};--radius:${o.radius ?? 12}px}
*{box-sizing:border-box}body{margin:0;overflow-wrap:break-word;word-break:normal;hyphens:none;font-family:${font.family},system-ui,"Segoe UI",Tahoma,sans-serif;color:var(--ink);background:var(--bg);line-height:1.85;font-size:${o.fontSize ?? 16}px}
img{max-width:100%;height:auto}
.wrap{max-width:1000px;margin:0 auto;padding:0 16px}
.strip{background:var(--stripBg);color:var(--stripInk);font-size:12px;padding:7px 12px;text-align:center}
/* The announcement bar in three shapes. The moving two carry the same lines the still one carries;
   under prefers-reduced-motion both stop and read as the plain line, because a bar that runs is a
   decoration and a shopper who asked her phone to stop moving things still needs the words. */
/* One cell, three lines stacked on it: the bar keeps the height of the longest line, so the text is
   never cut, and the box stays as tall as the still bar it replaces. */
.strip-slider{display:grid}
.strip-slider .strip-line{grid-area:1/1;opacity:0;animation:stripfade 12s infinite}
.strip-slider .strip-line:nth-child(2){animation-delay:4s}
.strip-slider .strip-line:nth-child(3){animation-delay:8s}
.strip-slider .strip-line:only-child{opacity:1;animation:none}
@keyframes stripfade{0%{opacity:0;transform:translateY(4px)}2%,32%{opacity:1;transform:none}36%,100%{opacity:0}}
.strip-marquee{overflow:hidden;white-space:nowrap;text-align:start}
.strip-marquee .strip-still{display:none}
.strip-marquee .strip-track{display:inline-flex;width:max-content;animation:striprun 20s linear infinite}
.strip-marquee .strip-set{display:inline-flex}
.strip-marquee .strip-run{white-space:nowrap;padding-inline-end:48px}
@keyframes striprun{from{transform:translateX(0)}to{transform:translateX(50%)}}
@media(prefers-reduced-motion:reduce){
  .strip-marquee{white-space:normal;text-align:center}
  .strip-marquee .strip-still{display:inline}
  .strip-marquee .strip-track{display:none}
  .strip-slider .strip-line{animation:none;opacity:1;display:none}
  .strip-slider .strip-line:first-child{display:block}
}
header.top{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--line);background:var(--headerBg);color:var(--headerInk)}
/* A header button with a long sentence in it pushed the page wider than the phone and sat on top of
   the brand. On a narrow screen the brand keeps its line and the button takes what is left, and the
   sentence wraps instead of running off the edge. */
header.top .btn{min-width:0;max-width:70%;white-space:normal;overflow-wrap:anywhere;text-align:center}
@media (max-width:520px){
  header.top{flex-wrap:nowrap;padding:8px 12px}
  header.top .brand{flex:0 0 auto;max-width:35%;overflow-wrap:anywhere}
  header.top .btn{flex:1 1 auto;font-size:13px;padding:8px 10px;line-height:1.35}
}
html,body{overflow-x:hidden}
@media (max-width:520px){.btn{white-space:normal;height:auto;min-height:var(--btn);padding:10px 12px;line-height:1.35;text-align:center}}
.brand{font-weight:800}
section{padding:22px 0;border-bottom:1px solid var(--line)}
h1{font-size:30px;line-height:1.4;margin:0 0 8px}
h2{font-size:22px;margin:0 0 12px}
.btn:hover,.cta:hover{background:var(--btnHoverBg)}
/* The offer block's own call to action is a button, not a link: it carries the same clothes as .btn,
   because a page whose primary action is blue underlined text asks the shopper to hunt for it. */
.btn,.cta{display:inline-flex;align-items:center;justify-content:center;width:100%;min-height:var(--btn);border-radius:var(--btnr);background:${o.buttonTone === "outline" ? "transparent" : "var(--btnBg)"};color:${o.buttonTone === "outline" ? "var(--btnBg)" : "var(--btnInk)"};border:2px solid var(--accent);font:inherit;font-weight:800;text-decoration:none;cursor:pointer;white-space:nowrap;padding:0 18px}
.price{display:flex;align-items:baseline;gap:10px;margin:10px 0;flex-wrap:wrap}
.price .now{font-size:30px;font-weight:800;color:var(--priceNow)}
.price .was{color:var(--priceWas);text-decoration:line-through}
.off{background:var(--offBg);color:var(--offInk);border-radius:8px;font-size:13px;padding:2px 8px;margin-inline-start:4px;white-space:nowrap}
.rating{font-size:14px;color:var(--ratingInk)}
.trustline{font-size:13px;color:var(--muted);margin:8px 0 0}
.slider{position:relative;max-width:1000px;margin-inline:auto;height:clamp(230px,58vw,420px);border-radius:var(--radius);overflow:hidden;background:transparent}
.slider .slides{position:absolute;inset:0}
.slider .slide{position:absolute;inset:0;margin:0;opacity:0;transition:opacity .4s ease}
.slider .slide.is-on{opacity:1}
.slider .slide img{width:100%;height:100%;object-fit:cover;object-position:center;display:block;padding:0}
.slider figcaption{position:absolute;inset-inline:0;bottom:0;background:rgba(0,22,58,.72);color:#fff;font-size:13px;padding:8px 12px}
.slider .snav{position:absolute;top:50%;transform:translateY(-50%);width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.9);color:#00163A;font-size:22px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center}
.slider .prev{inset-inline-start:8px}.slider .next{inset-inline-end:8px}
.slider .dots{position:absolute;bottom:44px;inset-inline:0;display:flex;gap:8px;justify-content:center}
@media (min-width:900px){.slider{height:340px}}
/* Hero: the product photo is the hero, inside a full-width light panel, the words below it. */
.hero-full{position:relative;display:flex;flex-direction:column;padding:0}
/* A flex column will not shrink an item below its own min-content, so a price line that refuses to
   wrap (nowrap numbers) made both the words and the picture 445px wide inside a 358px column, and the
   page clipped them. min-width:0 lets them be as narrow as the screen, and the price row wraps. */
.hero-full .hero-media{position:relative;width:100%;max-width:100%;min-width:0;background:transparent;border:0;border-radius:var(--radius);overflow:hidden;aspect-ratio:1/1;order:2}
.hero-full .hero-copy{order:1;width:100%;max-width:100%;min-width:0}
.hero-full .hero-copy .price{flex-wrap:wrap;row-gap:4px}
@media (min-width:900px){
  /* The words keep the wider column and the picture takes the rest, side by side, so the offer, the
     price and the button are all on the first screen of a laptop. A picture that fills the width by
     itself pushes them under the fold, which is the one thing this page cannot afford. */
  .hero-full{display:grid;grid-template-columns:1fr 45%;align-items:center;gap:24px}
  .hero-full .hero-media{order:2;aspect-ratio:auto;height:min(70vh,560px)}
  .hero-full .hero-copy{order:1;text-align:right}
}
.hero-full .hero-media::after{content:none}
.hero-full .slider{position:absolute;inset:0;max-width:none;height:100%;border-radius:0;background:transparent}
.hero-full .slide img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;padding:0;max-height:none}
.slide video,.hero-big video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;background:#0b0f14}
.hero-big{position:relative;overflow:hidden;border-radius:var(--radius)}
.hero-big video,.hero-big img{position:relative;display:block;width:100%;height:auto}
.hero-clip{width:100%;height:auto;display:block;border-radius:var(--radius);background:#0b0f14}

.hero-full .slider figcaption{display:none}
.hero-full .hero-copy{position:relative;z-index:1;max-width:1000px;margin-inline:auto;padding:20px 16px 6px;color:inherit;text-align:center}
.hero-full .hero-copy .sub{color:var(--subInk,var(--muted))}
.hero-full .hero-copy .price{justify-content:center}
.hero-full .hero-copy .btn{display:block;max-width:420px;margin:14px auto 0}
.hero-full .slider .snav{width:44px;height:44px;z-index:3;background:rgba(255,255,255,.92);color:#00163A}
.hero-full .slider .dots{z-index:3;top:auto;bottom:12px;inset-inline:0;justify-content:center}
.hero-full .slider .dot{background:rgba(0,0,0,.22)}
.hero-full .slider .dot.is-on{background:#00163A}
@media(min-width:900px){.hero-full .hero-media{aspect-ratio:16/9}.hero-full .hero-copy{padding:24px 24px 8px}}
@media(max-width:760px){.hero-full .hero-copy{padding:16px 14px 4px}}
.clip{max-width:1000px;margin-inline:auto}
.clip .sub{color:var(--subInk,var(--muted));margin:0 0 14px}
.clipbox{position:relative;border-radius:var(--radius);overflow:hidden;border:1px solid var(--line);aspect-ratio:4/5;background:#0b0f14}
@media(min-width:900px){.clipbox{aspect-ratio:21/9}}
/* The clip beside its words: on a wide screen the clip keeps the bigger half and the title sits next
   to it, so the section does not open with two lines of text and then a video below the fold. */
@media(min-width:900px){
  .clip-split{display:grid;grid-template-columns:1fr 1.15fr;gap:20px;align-items:center}
  .clip-split .clipcopy{order:1}
  .clip-split .clipbox{order:2;aspect-ratio:16/9}
  .clip-split .clipcopy h2{margin-bottom:6px}
}
.clipbox img,.clipbox video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.clipvideo{opacity:0;transition:opacity .35s ease}
.clipvideo.is-on{opacity:1}
.clipbadge{position:absolute;inset-inline-start:12px;top:12px;z-index:2;background:rgba(0,0,0,.62);color:#fff;font-size:12px;font-weight:700;padding:5px 10px;border-radius:999px}
.slider .dot{width:10px;height:10px;border-radius:50%;border:0;background:rgba(255,255,255,.6);cursor:pointer;padding:0}
.slider .dot.is-on{background:#fff}
@media(prefers-reduced-motion:reduce){.slider .slide{transition:none}}
.hero{display:grid;gap:16px;grid-template-columns:1fr 1fr;align-items:start}
.hero img{width:100%;border-radius:var(--radius);display:block;background:var(--soft)}
/* No single-column override here: it sat after the desktop rule and quietly turned the two columns
   back into one. The picture fills its frame instead of being letterboxed inside it. */
.hero-full>.hero-media>img{max-height:none;height:100%;object-fit:cover}
.hero-stacked{grid-template-columns:1fr}
.closing{margin:20px auto;max-width:640px;text-align:center;color:var(--muted);font-size:15px;line-height:1.8}
.gallery{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;max-width:100%;min-width:0}
.gallery img{width:74px;height:74px;object-fit:cover;border-radius:10px;border:1px solid var(--line)}
.gallery.g-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.gallery.g-grid img{width:100%;height:auto;aspect-ratio:1}
.gallery.g-large img{width:120px;height:120px}
.hero-big{width:100%;height:auto;border-radius:12px}
.g-large{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));min-width:0}
.g-large img{width:100%;max-width:100%;height:auto;border-radius:var(--radius)}
.gallery img{max-width:100%}
.g-grid{display:grid;grid-template-columns:repeat(3,1fr)}
.g-grid img{width:100%;height:110px}
.g-thumbs img{width:74px;height:74px}
.cards,.iconfeat,.compare{display:grid;gap:12px;grid-template-columns:repeat(2,1fr)}
.card{background:var(--cardBg);border:1px solid var(--cardBorder);border-radius:var(--radius);padding:14px}
.reviews{display:flex;gap:14px;align-items:center}
.score{font-size:34px;font-weight:800}
.trust{list-style:none;padding:0;margin:0;color:var(--trustInk)}
.trust li{padding:8px 0;border-bottom:1px dashed var(--line)}
.specs{width:100%;border-collapse:collapse}
.specs td{padding:9px 6px;border-bottom:1px solid var(--line)}
.order label{display:block;margin:10px 0;font-weight:700;font-size:14px}
.order input,.order select,.order textarea{width:100%;margin-top:6px;padding:12px;border:1px solid var(--inputBorder);border-radius:10px;font:inherit;background:var(--inputBg);color:var(--inputInk)}
.bundles{display:grid;gap:8px;grid-template-columns:repeat(3,1fr);margin-bottom:10px}
.bundlecard{border:2px solid var(--line);border-radius:12px;padding:10px;text-align:center;cursor:pointer}
.bundlecard input{width:auto;margin:0 0 4px}
.bundlecard em{display:block;font-style:normal;font-weight:800;color:var(--accent)}
.total{display:flex;justify-content:space-between;font-weight:800;margin:14px 0;padding-top:12px;border-top:1px solid var(--line)}
.total span{text-decoration:none}
.ship{display:flex;justify-content:space-between;color:var(--muted);font-size:14px;margin:8px 0 0}
.err{display:block;color:#ff6b6b;font-size:12.5px;font-weight:700;margin-top:4px}
html{scroll-behavior:smooth}
.floatcta{position:fixed;right:18px;left:auto;bottom:calc(env(safe-area-inset-bottom, 0px) + 18px);z-index:60;display:inline-flex;align-items:center;justify-content:center;background:var(--accent);color:#fff;text-decoration:none;font-weight:800;font-size:15px;padding:0 22px;height:52px;border-radius:999px;box-shadow:0 10px 24px rgba(0,0,0,.28);opacity:0;transform:translateY(14px);pointer-events:none;transition:opacity .2s ease,transform .2s ease}
.floatcta.show{opacity:1;transform:none;pointer-events:auto;animation:breathe 3s ease-in-out infinite}
@keyframes breathe{0%,100%{box-shadow:0 10px 24px rgba(0,0,0,.26)}50%{box-shadow:0 10px 32px rgba(0,0,0,.42)}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}.floatcta{transition:none}.floatcta.show{animation:none}}
body.form-in-view .floatcta{opacity:0!important;transform:translateY(14px)!important;pointer-events:none!important;animation:none!important}
@media(max-width:760px){.floatcta{left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom, 0px) + 12px);height:54px;font-size:16px}}
/* The tabbed description: a row that scrolls sideways on a phone instead of squeezing four labels
   into one line, and a 44px target so one thumb opens the tab it aimed at. */
.dtabs{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch;margin:0 0 12px;padding:0 0 8px;border-bottom:1px solid var(--line)}
.dtabs button{flex:0 0 auto;min-height:44px;padding:10px 14px;border:1px solid var(--line);border-radius:999px;background:var(--cardBg);color:var(--ink);font:inherit;font-weight:700;font-size:14px;white-space:nowrap;scroll-snap-align:start;cursor:pointer}
.dtabs button[aria-selected="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.dpanel[hidden]{display:none}
.dpanel{margin:0 0 12px}
.dblock summary{cursor:pointer;font-weight:800;font-size:17px}
.details .dblock{margin:18px 0}
.details h3{font-size:17px;margin:0 0 8px}
.dcards{display:grid;gap:10px;grid-template-columns:1fr 1fr}
.dcard{display:flex;gap:10px;align-items:flex-start;background:var(--soft,#f7f3ec);border:1px solid var(--line);border-radius:var(--radius);padding:12px}
.dnum{font-weight:800;color:var(--accent);font-size:13px;opacity:.75;line-height:1.9}
.dcard p{margin:0;font-size:14.5px;line-height:1.85}
.dsteps,.dlist{margin:0;padding-inline-start:20px;line-height:1.95}
@media(max-width:760px){.dcards{grid-template-columns:1fr}}
input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.total #total{text-decoration:none;line-height:1.6;white-space:nowrap}
.faq{border-bottom:1px solid var(--line);padding:10px 0}
.faq summary{cursor:pointer;font-weight:700;color:var(--faqInk)}
.wa{position:fixed;left:12px;bottom:calc(var(--sticky-h, 0px) + 16px);background:#25d366;color:#fff;border-radius:999px;padding:0 14px;height:48px;display:inline-flex;align-items:center;text-decoration:none;font-weight:800;font-size:14px;z-index:40;box-shadow:0 4px 12px rgba(0,0,0,.18);transition:bottom .15s ease}
.sticky{position:fixed;right:0;left:0;bottom:0;background:var(--stickyBg);border-top:1px solid var(--line);padding:8px 12px;display:none;align-items:center;justify-content:space-between;gap:10px;z-index:50;box-shadow:0 -4px 16px var(--shadowInk)}
.sticky.show{display:flex}
/* the sticky bar carries the same actions, so the floating button steps aside instead of stacking on it */
body.sticky-on .wa{display:none}
body.form-in-view .sticky{display:none!important}
.sticky .p{font-weight:800;font-size:15px}
.sticky .p small{display:block;color:var(--muted);font-weight:400;font-size:11px}
/* The bar's quantity: the shopper who already decided should not have to scroll to the form to say
   how many. The stepper writes the form's own field, so the total is computed once, in one place. */
.sticky .qbar{display:inline-flex;align-items:center;border:1px solid var(--inputBorder);border-radius:999px;overflow:hidden;background:var(--inputBg)}
.sticky .qbtn{width:38px;height:40px;border:0;background:transparent;color:var(--ink);font:inherit;font-size:20px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center}
.sticky .qbtn:active{background:#eef1f6}
.sticky .qv{min-width:26px;text-align:center;font-weight:800;font-size:15px;color:var(--ink)}
.sticky .btn{width:auto;padding:12px 18px}
footer{color:var(--footerInk);background:var(--footerBg);padding:22px 16px;font-size:13px;text-align:center}
footer.wide{background:var(--soft)}
${skin.head}
@media(max-width:760px){.wa{display:none}.sticky .wa-inline{display:inline-flex!important}.hero{grid-template-columns:1fr;gap:8px}h1{font-size:19px;margin:0 0 2px}body{padding-bottom:64px}.iconfeat,.compare{grid-template-columns:1fr}.hero img{max-height:20vh;object-fit:cover}.slider{height:230px}.slider .snav{width:48px;height:48px;font-size:26px}.hero-full>.hero-media>img{height:100%;max-height:none}.hero .gallery img{height:56px;width:56px}.sub{font-size:14px;margin:0 0 8px}.hero .price{margin:4px 0}.hero .btn{margin:6px 0}.hero-trust{margin:0 0 8px;padding:0 16px}}
/* wave 1 of the imported settings: colours, type rhythm, spacing, button hover */
${o.lineColor || o.panelColor || o.softColor ? `:root{${o.lineColor ? `--line:${o.lineColor};` : ""}${o.panelColor ? `--panel:${o.panelColor};` : ""}${o.softColor ? `--soft:${o.softColor};` : ""}}` : ""}
${o.linkColor ? `a{color:${o.linkColor}}` : ""}
${o.h1LineHeight || o.h1Spacing !== undefined ? `h1{${o.h1LineHeight ? `line-height:${o.h1LineHeight};` : ""}${o.h1Spacing !== undefined ? `letter-spacing:${o.h1Spacing}px;` : ""}}` : ""}
${o.subLineHeight || o.subSpacing !== undefined ? `.sub{${o.subLineHeight ? `line-height:${o.subLineHeight};` : ""}${o.subSpacing !== undefined ? `letter-spacing:${o.subSpacing}px;` : ""}}` : ""}
${o.sectionPad ? `section{padding:${o.sectionPad}px 0}` : ""}
${o.btnHoverColor ? `.btn:hover,.btn:focus-visible{background:${o.btnHoverColor};border-color:${o.btnHoverColor}}` : ""}
.countdown{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:6px 0}
.countdown div{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:8px 12px;min-width:64px;text-align:center}
.countdown b{display:block;font-size:22px;line-height:1.2}
.countdown span{font-size:11px;color:var(--muted)}
.stock{display:inline-block;background:#fff4e5;color:#8a5a00;border-radius:8px;padding:4px 10px;font-size:13px;font-weight:700;margin:6px 0}
.pricebox{background:var(--panel);border:1px solid var(--cardBorder);border-radius:var(--radius);padding:18px 16px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px}
.pricebox .now{font-size:34px;font-weight:800;color:var(--priceNow);line-height:1.2}
.pricebox .was{color:var(--priceWas);text-decoration:line-through;font-size:16px}
.pricebox .off{background:var(--offBg);color:var(--offInk);border-radius:999px;padding:2px 8px;font-size:13px;font-weight:800;text-decoration:none;display:inline-block;margin-inline-start:6px}
.pricebox .cta{margin-top:8px;width:100%;max-width:420px}
/* The specs as cards: the same rows, read across instead of down. */
.speccards{display:grid;gap:8px;grid-template-columns:1fr}
.speccard{display:flex;justify-content:space-between;align-items:baseline;gap:12px;background:var(--cardBg);border:1px solid var(--cardBorder);border-radius:calc(var(--radius) - 6px);padding:10px 12px}
.speccard span{color:var(--muted);font-size:14px}
.speccard strong{font-weight:800}
@media(min-width:640px){.speccards{grid-template-columns:1fr 1fr}}
/* The trust lines as a grid of ticks instead of one inline strip. */
/* The proof as two halves: the store's own score on one side and the sentence on the other, so a
   shopper who trusts numbers and one who trusts words each find theirs without scrolling. */
.proofsplit{display:grid;gap:12px;grid-template-columns:1fr}
@media(min-width:760px){.proofsplit{grid-template-columns:1fr 1fr;align-items:stretch}}
.proofsplit .reviews{margin:0}
/* The questions as a numbered list with the answers open: nothing to press, everything readable. */
.faqnum{list-style:none;padding:0;margin:0;counter-reset:q;display:flex;flex-direction:column;gap:10px}
.faqnum li{counter-increment:q;background:var(--cardBg);border:1px solid var(--cardBorder);border-radius:calc(var(--radius) - 6px);padding:12px 14px;position:relative;padding-inline-start:44px}
.faqnum li::before{content:counter(q);position:absolute;inset-inline-start:12px;top:12px;width:22px;height:22px;border-radius:50%;background:var(--accent);color:var(--btnInk);font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center}
.faqnum li p{margin:6px 0 0;color:var(--muted)}
.trustgrid{list-style:none;padding:0;margin:0;display:grid;gap:8px;grid-template-columns:1fr}
.trustgrid li{display:flex;gap:8px;align-items:flex-start;background:var(--cardBg);border:1px solid var(--cardBorder);border-radius:calc(var(--radius) - 6px);padding:10px 12px;color:var(--trustInk)}
.trustgrid li span{color:#0b7a3b;font-weight:800;line-height:1.4}
@media(min-width:640px){.trustgrid{grid-template-columns:1fr 1fr}}
/* What is in the box, as one checked list. */
.boxlist{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:6px}
.boxlist li{display:flex;gap:8px;align-items:flex-start}
.boxlist li span{color:#0b7a3b;font-weight:800;line-height:1.4}

/* The offer's card: the discount rides the card's edge, the price and the button sit on opposite sides
   of a wide screen, and everything is one bordered block instead of loose lines. */
.pricecard{position:relative;background:var(--cardBg);border:2px solid var(--accent);border-radius:var(--radius);padding:22px 16px 18px;display:flex;flex-direction:column;gap:12px;align-items:stretch;text-align:center}
.pricecard .offbadge{position:absolute;top:-13px;inset-inline-start:16px;background:var(--offBg);color:var(--offInk);border-radius:999px;padding:3px 12px;font-size:13px;font-weight:800}
.pricecard .now{font-size:36px;font-weight:800;color:var(--priceNow);line-height:1.15}
.pricecard .was{color:var(--priceWas);text-decoration:line-through;font-size:16px}
.pricecard .pcside{display:flex;flex-direction:column;gap:8px;align-items:center}
.pricecard .cta{width:100%;max-width:420px}
@media(min-width:760px){
  .pricecard{display:grid;grid-template-columns:1fr auto;align-items:center;gap:18px 24px;text-align:start;padding:22px 22px 20px}
  .pricecard .pcmain{justify-self:start}
  .pricecard .pcside{align-items:flex-end}
  .pricecard .cta{width:auto;min-width:240px}
}
/* The saving row: the number, what it was, and the amount she keeps — on one line. */
.pricerow{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:center;gap:10px;padding:6px 0 2px}
.pricerow .now{font-size:38px;font-weight:800;color:var(--priceNow);line-height:1.1}
.pricerow .was{color:var(--priceWas);text-decoration:line-through;font-size:16px}
#offer .pricerow .savechip{background:var(--offBg);color:var(--offInk);border-radius:999px;padding:3px 12px;font-size:14px;font-weight:800}
.savechip{display:inline-block;background:var(--offBg);color:var(--offInk);border-radius:999px;padding:3px 12px;font-size:13px;font-weight:800}
#offer .pricerow + .countdown,#offer .pricerow + .stock{margin-top:8px}
#offer > .cta{display:flex;width:100%;max-width:420px;margin:12px auto 0;text-align:center}
/* Hero, text over the picture: the words sit on the photo with a shade behind them so they stay
   readable on a light product shot as well as a dark one. */
.hero-overlay{position:relative;display:block;padding:0}
.hero-overlay .hero-media{position:relative;width:100%;max-width:100%;min-width:0;border-radius:var(--radius);overflow:hidden;aspect-ratio:4/5}
/* The words sit on the photo, so the photo has to give way: a shade that is near-solid behind the price
   and the button and still present behind the headline, plus a shadow on the letters. A light product
   shot is the hard case — white text on a white box is not a design, it is an unreadable page. */
/* The words sit on the picture, so they sit on their own panel: a shade that fades over a photograph
   is a gamble on the photograph, and a light, busy product shot wins that gamble. The panel is nearly
   solid, which keeps white text readable on the lightest shot a store can upload. */
.hero-overlay .hero-copy{position:absolute;inset-inline:0;bottom:0;z-index:2;color:#fff;text-align:start;padding:16px 14px 18px;margin:0 8px 8px;border-radius:calc(var(--radius) - 4px);background:rgba(8,12,20,.86)}
/* The overlay puts white words on a dark plate, and the per-element colour pickers must not overrule
   that: a headline tinted for the light page landed here at 1.1:1 and stopped being readable. These
   selectors are more specific than the element rules, so the plate's own colours win. */
.hero-overlay .hero-copy h1,.hero-overlay .hero-copy .now,.hero-overlay .hero-copy .btn{text-shadow:0 1px 6px rgba(0,0,0,.65)}
.hero-overlay .hero-copy h1,.hero-overlay .hero-copy .now{color:#fff}
.hero-overlay .hero-copy .sub{color:rgba(255,255,255,.9)}
.hero-overlay .hero-copy .now{color:#fff}
.hero-overlay .hero-copy .was{color:rgba(255,255,255,.78)}
.hero-overlay .hero-copy .btn{margin-top:12px}
.hero-overlay .slider{position:absolute;inset:0;max-width:none;height:100%;border-radius:0;background:transparent}
.hero-overlay .slide img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;padding:0;max-height:none}
.hero-overlay .slider figcaption{display:none}
.hero-overlay .slider .snav,.hero-overlay .slider .dots{display:none}
@media(min-width:900px){.hero-overlay .hero-media{aspect-ratio:21/9}.hero-overlay .hero-copy{padding:26px 30px 30px;max-width:620px}}
/* Hero, no picture: the words carry the first screen on their own. */
.hero-none{display:block}
.hero-none .hero-media{display:none}
.hero-none .hero-copy{max-width:760px;margin-inline:auto;padding:8px 4px 4px;text-align:center}
.hero-none .hero-copy .price{justify-content:center}
/* wave 2 of the imported settings: container, alignment, columns */
${o.containerWidth ? `.wrap{max-width:${o.containerWidth}px}` : ""}
${o.heroAlign === "center" ? `.hero-copy{text-align:center}.hero-copy .price{justify-content:center}` : ""}
${String(o.featuresColumns) === "3" ? `.iconfeat,.cards{grid-template-columns:repeat(3,1fr)}` : ""}
/* text never runs past its container, whatever size the merchant picked */
h1,h2,.sub,.price .now,.off,.trustline,footer p{max-width:100%;overflow-wrap:anywhere;word-break:break-word;hyphens:none;white-space:normal}
.btn,.cta{max-width:100%;overflow-wrap:anywhere}
/* what the merchant set for one element wins, including on a phone */
${typeCss}
.cmp{width:100%;border-collapse:collapse;font-size:15px}
.cmp th{text-align:start;font-size:12px;color:var(--muted);font-weight:700;padding:6px 8px;border-bottom:1px solid var(--line)}
.cmp td{padding:10px 8px;border-bottom:1px solid var(--line)}
.cmp tr.one td{color:var(--muted)}
.cmp td:last-child{font-weight:800;color:var(--priceNow);white-space:nowrap}
.upsell .upcard{display:flex;flex-direction:column;gap:10px;background:var(--cardBg);border:1px solid var(--cardBorder);border-radius:var(--radius);padding:14px}
.upsell .upcopy{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px;min-width:0}
.upsell .upprice{font-weight:800;color:var(--priceNow)}
.upsell .btn{margin:0}
@media(min-width:760px){.upsell .upcard{flex-direction:row;align-items:center;justify-content:space-between}.upsell .btn{width:auto;padding:0 18px}}
.categoriesblock{padding:28px 0}
.cat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px}
.cat-tile{display:flex;flex-direction:column;align-items:center;gap:6px;text-decoration:none;color:var(--ink);border:1px solid var(--cardBorder);border-radius:var(--radius);background:var(--cardBg);padding:10px;text-align:center}
.cat-tile img{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:10px;display:block}
.cat-name{font-size:.92em;font-weight:700}
.productsgrid,.productslist,.productsfeatured{padding:28px 0}
.pg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
.pg-card{display:flex;flex-direction:column;gap:6px;text-decoration:none;color:var(--ink);background:var(--cardBg);border:1px solid var(--cardBorder);border-radius:var(--radius);overflow:hidden;padding-bottom:8px}
.pg-card img{width:100%;aspect-ratio:1/1;object-fit:cover;display:block}
.pg-name{font-size:.95em;padding:0 8px}
.pg-price{font-weight:800;padding:0 8px}
.pl-rows{display:flex;flex-direction:column;gap:10px}
.pl-row{display:flex;align-items:center;gap:10px;text-decoration:none;color:var(--ink);border:1px solid var(--cardBorder);border-radius:var(--radius);padding:8px}
.pl-thumb img{width:64px;height:64px;object-fit:cover;border-radius:8px;display:block}
.pl-name{flex:1}
.pl-price{font-weight:800}
.pf-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px}
.pf-card{display:flex;flex-direction:column;gap:6px;text-decoration:none;color:var(--ink);border:1px solid var(--cardBorder);border-radius:var(--radius);overflow:hidden;background:var(--cardBg);padding-bottom:10px}
.pf-card img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}
.htmlblock{padding:24px 0}
.htmlblock img{max-width:100%;height:auto}
.htmlblock table{width:100%;border-collapse:collapse}
.htmlblock th,.htmlblock td{border:1px solid var(--line);padding:8px;text-align:start}
.sliderblock{padding:28px 0}
.ss-track{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;padding:0 16px 6px;scrollbar-width:thin}
.ss-track:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ss{flex:0 0 86%;max-width:520px;margin:0;scroll-snap-align:center}
.ss img{display:block;width:100%;height:auto;border-radius:var(--radius);object-fit:cover}
.ss figcaption{margin-top:6px;font-size:.88em;color:var(--muted);text-align:center}
@media (min-width:760px){.ss{flex-basis:48%}}
.imageblock{padding:28px 0}
.imageblock figure{margin:0}
.imageblock img{display:block;width:100%;height:auto;border-radius:var(--radius);object-fit:cover}
.imageblock figcaption{margin-top:8px;font-size:.9em;color:var(--muted);text-align:center}
.textblock{padding:34px 0;border-top:1px solid var(--line)}
.textblock h2{font-size:1.35em;line-height:1.5;margin:0 0 12px;color:var(--ink)}
.textblock p{margin:0 0 12px;color:var(--ink)}
.textblock p:last-child{margin-bottom:0}
.demobadge{position:relative;z-index:3;background:transparent;color:var(--demobadgeInk);font-size:11px;font-weight:600;text-align:center;padding:6px 10px;letter-spacing:.2px}
${cssForElementStyles(o.elementStyles ?? {})}
${customCssBlock(o.customCss, o.sectionCss)}
${designTokensCss(font.family)}</style>
${metaId(o.metaPixelId) ? `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${esc(metaId(o.metaPixelId))}');fbq('track','PageView');</script>` : ""}
${tiktokId(o.tiktokPixelId) ? `<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e){var n="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=n;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]={};var o=d.createElement("script");o.type="text/javascript";o.async=!0;o.src=n+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${esc(tiktokId(o.tiktokPixelId))}');ttq.page();}(window,document,'ttq');</script>` : ""}
${ga4Id(o.ga4Id) ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(ga4Id(o.ga4Id))}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${esc(ga4Id(o.ga4Id))}');</script>` : ""}
</head><body>
${(() => {
  const lines = trust.slice(0, 3);
  const one = esc(lines.join(" · "));
  if (o.stripShape === "marquee") {
    // Four runs to a set, two identical sets: the second enters exactly as the first leaves, so the
    // run never jumps, and four runs are wider than the bar on a desktop. The still line is the words
    // a screen reader reads and what a phone that asked for less motion gets instead of the run.
    const runs = Array.from({ length: 4 }, () => `<span class="strip-run">${one}</span>`).join("");
    return `<div class="strip strip-marquee" data-block="strip"><span class="strip-still">${one}</span><span class="strip-track" aria-hidden="true"><span class="strip-set">${runs}</span><span class="strip-set">${runs}</span></span></div>`;
  }
  if (o.stripShape === "slider") {
    return `<div class="strip strip-slider" data-block="strip">${lines.map((line) => `<span class="strip-line">${esc(line)}</span>`).join("")}</div>`;
  }
  return `<div class="strip" data-block="strip">${one}</div>`;
})()}
<header class="top" data-block="header"><span class="brand">${esc(facts.brand)}</span><a class="btn" style="width:auto;padding:10px 16px" href="#order">${headerCta}</a></header>
<div class="wrap">
${o.order
  .map((id) => {
    const base = baseSection(id);
    // A copy renders the same builders with its own settings; everything it did not override stays
    // the page's. `sections` is the page's own render, so the original never moves.
    const overrides = o.instances?.[id];
    const own = overrides ? buildSections({ ...o, ...overrides, order: o.order, instances: o.instances }) : sections;
    const html = own[base] ?? "";
    if (base !== "hero") return withBlock(id, html);
    const videoOnPage = o.order.some((entry) => baseSection(entry) === "video");
    return withBlock(id, html) + (videoOnPage ? "" : withBlock("video", videoSection));
  })
  .join("\n")}
</div>
${facts.whatsapp && o.showWhatsapp !== false ? `<a class="wa" href="https://wa.me/${esc(facts.whatsapp)}" target="_blank" rel="noopener">${esc(T("footer.whatsapp"))}</a>` : ""}
<a class="floatcta" id="floatcta" href="#order">${esc(T("float.cta"))}</a>
<div class="sticky" id="sticky"${o.showSticky === false ? ' style="display:none!important"' : ""}>${o.showBarQty === false ? "" : `<div class="qbar" id="qbar" role="group" aria-label="${esc(T("form.qty"))}"><button type="button" class="qbtn" data-q="-1" aria-label="أقل">−</button><output class="qv" id="qbar-v">1</output><button type="button" class="qbtn" data-q="1" aria-label="أكثر">+</button></div>`}${facts.price ? `<div class="p"><span id="bar-now">${esc(money(facts.price, facts.currency))}</span> ${facts.wasPrice ? `<small id="bar-was">${esc(money(facts.wasPrice, facts.currency))}</small>` : ""}</div>` : ""}${facts.whatsapp ? `<a class="wa-inline" href="https://wa.me/${esc(facts.whatsapp)}" target="_blank" rel="noopener" style="display:none;align-items:center;height:44px;padding:0 12px;border-radius:999px;background:#25d366;color:#fff;text-decoration:none;font-weight:800;font-size:13px;white-space:nowrap">واتساب</a>` : ""}<a class="btn" href="#order">${cta(0)}</a></div>
${pick(bank.closing, o.closingIndex).trim() ? `<p class="closing">${esc(pick(bank.closing, o.closingIndex).trim())}</p>` : ""}
${o.showDemoBadge === false ? "" : `<div class="demobadge" role="note">${esc(T("badge.demo"))}</div>`}<footer data-block="footer"${o.footer === "wide" ? ' class="wide"' : ""}>${esc(facts.brand)} · ${esc(trust.join(" · "))}</footer>
<script>
(function () {
  var root = document.getElementById("heroSlider");
  if (!root) return;
  var slides = [].slice.call(root.querySelectorAll(".slide"));
  var dots = [].slice.call(root.querySelectorAll(".dot"));
  if (slides.length < 2) return;
  var i = 0;
  var timer = null;
  var auto = parseInt(root.getAttribute("data-auto") || "5000", 10);
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function show(n) {
    i = (n + slides.length) % slides.length;
    slides.forEach(function (slide, k) { slide.classList.toggle("is-on", k === i); });
    dots.forEach(function (dot, k) { dot.classList.toggle("is-on", k === i); });
  }
  function start() { if (reduce || timer) return; timer = setInterval(function () { show(i + 1); }, auto); }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  root.addEventListener("pointerdown", stop, { passive: true });
  root.addEventListener("touchstart", stop, { passive: true });
  root.addEventListener("mouseenter", stop);
  var next = root.querySelector(".next"), prev = root.querySelector(".prev");
  if (next) next.addEventListener("click", function (e) { e.preventDefault(); stop(); show(i + 1); });
  if (prev) prev.addEventListener("click", function (e) { e.preventDefault(); stop(); show(i - 1); });
  dots.forEach(function (dot) { dot.addEventListener("click", function () { stop(); show(parseInt(dot.getAttribute("data-i"), 10)); }); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); else start(); });
  start();
})();
</script>
<script>
(function () {
  var form = document.getElementById("order-form");
  if (!form) return;
  var bundle = document.getElementById("bundle");
  var total = document.getElementById("total");
  var msg = document.getElementById("order-msg");
  var sticky = document.getElementById("sticky");
  var currency = ${JSON.stringify(facts.currency)};
  // Every message the form shows is the merchant's own text, escaped into the page as data.
  var MSG = ${JSON.stringify({
    need_name_phone: pageText(copy, "form.err_name_phone"),
    need_all: pageText(copy, "form.err_all"),
    sending: pageText(copy, "form.sending"),
    done: pageText(copy, "form.done_title"),
    failed: pageText(copy, "form.failed"),
    offline: pageText(copy, "form.offline"),
    bundle: pageText(copy, "form.bundle_default"),
    err_name: pageText(copy, "form.err_name"),
    err_phone: pageText(copy, "form.err_phone"),
    err_gov: pageText(copy, "form.err_gov"),
    err_address: pageText(copy, "form.err_address"),
    err_qty: pageText(copy, "form.err_qty"),
    ship_unknown: pageText(copy, "form.ship_unknown"),
    ship_free: pageText(copy, "form.ship_free"),
    after: pageText(copy, "form.after"),
    order_no: pageText(copy, "form.order_no"),
  })};
  function safeText(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var SHIP = ${JSON.stringify(SHIP_MAP)};
  function currentBundle() {
    var radio = form.querySelector('input[name="bundle"]:checked');
    if (radio) return Number(radio.value);
    // سعر مش معروف بيرجع null، مش صفر: صفر معناه «ببلاش» على شاشة العميل.
    return bundle ? Number(bundle.value) : ${Number.isFinite(facts.price) ? facts.price : "null"};
  }
  var cd = document.getElementById("cd");
  if (cd) {
    var end = new Date(cd.getAttribute("data-end")).getTime();
    var cells = cd.querySelectorAll("b");
    var tick = function () {
      var left = end - Date.now();
      if (left <= 0) { cd.remove(); return; }
      var s = Math.floor(left / 1000);
      var parts = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
      for (var i = 0; i < cells.length; i += 1) cells[i].textContent = String(parts[i]).padStart(2, "0");
    };
    tick();
    setInterval(tick, 1000);
  }
  function qtyValue() {
    var el = form.querySelector('[name="qty"]');
    var n = el ? Number(el.value) : 1;
    return n >= 1 ? Math.floor(n) : 0;
  }
  function shipValue() {
    var el = form.querySelector('[name="governorate"]');
    var gov = el ? el.value : "";
    return gov && SHIP[gov] != null ? Number(SHIP[gov]) : null;
  }
  function renderTotal() {
    var ship = shipValue(), qty = qtyValue() || 1;
    var shipEl = document.getElementById("ship");
    if (shipEl) shipEl.textContent = ship == null ? MSG.ship_unknown : (ship === 0 ? MSG.ship_free : ship.toLocaleString("en-US") + (currency ? " " + currency : ""));
    var cbTotal = currentBundle();
    if (total) total.textContent = Number.isFinite(cbTotal) ? (cbTotal * qty + (ship || 0)).toLocaleString("en-US") + (currency ? " " + currency : "") : "—";
  }
  function setErr(key, text) {
    var el = form.querySelector('[data-err="' + key + '"]');
    if (!el) return;
    if (text) { el.textContent = text; el.hidden = false; } else { el.textContent = ""; el.hidden = true; }
  }
  function validate() {
    var d = Object.fromEntries(new FormData(form).entries());
    var name = String(d.name || "").trim(), phone = String(d.phone || "").trim();
    var gov = String(d.governorate || ""), addr = String(d.address || "").trim();
    var qty = Number(d.qty || 1);
    var bad = false;
    if (name.length < 2) { setErr("name", MSG.err_name); bad = true; } else setErr("name", "");
    if (!/^01[0125][0-9]{8}$/.test(phone)) { setErr("phone", MSG.err_phone); bad = true; } else setErr("phone", "");
    if (!gov) { setErr("gov", MSG.err_gov); bad = true; } else setErr("gov", "");
    if (addr.length < 10) { setErr("address", MSG.err_address); bad = true; } else setErr("address", "");
    if (!(qty >= 1)) { setErr("qty", MSG.err_qty); bad = true; } else setErr("qty", "");
    return bad ? null : { name: name, phone: phone, gov: gov, addr: addr, qty: Math.floor(qty) };
  }
  // The bar's stepper is a shortcut for the form's quantity field, never a second source of truth:
  // it writes the field and lets the form's own total be the one that is computed.
  var qbar = document.getElementById("qbar");
  // صفر-مقصود: صفحة من غير سعر مشطوب — الصفر هنا معناه «مفيش سعر قديم»، والشرط (WAS > 0) تحته هو اللي بيمنع عرض الشارة.
  var WAS = ${Number.isFinite(facts.wasPrice) && facts.wasPrice > Number(facts.price) ? facts.wasPrice : 0};
  function moneyFmt(n) { return n.toLocaleString("en-US") + (currency ? " " + currency : ""); }
  // The bar's big number is what the shopper would pay for that many, so it agrees with the form's
  // total whenever delivery has not been picked yet. The struck price moves with it, or it would
  // claim a discount the total does not show.
  function syncBar() {
    var q = qtyValue() || 1;
    var now = document.getElementById("bar-now");
    var was = document.getElementById("bar-was");
    var cbNow = currentBundle();
    if (now) now.textContent = Number.isFinite(cbNow) ? moneyFmt(cbNow * q) : "—";
    if (was && WAS > 0) was.textContent = moneyFmt(WAS * q);
  }
  function syncQty() {
    var out = document.getElementById("qbar-v");
    if (out) out.textContent = String(qtyValue() || 1);
    syncBar();
  }
  if (qbar) {
    qbar.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-q]") : null;
      if (!btn) return;
      var el = form.querySelector('[name="qty"]');
      if (!el) return;
      var next = (qtyValue() || 1) + Number(btn.getAttribute("data-q"));
      if (next < 1) next = 1;
      if (next > 99) next = 99;
      el.value = String(next);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      syncQty();
    });
    var qtyField = form.querySelector('[name="qty"]');
    if (qtyField) qtyField.addEventListener("input", syncQty);
    syncQty();
  }
  if (bundle) bundle.addEventListener("change", function () { renderTotal(); syncQty(); });
  form.querySelectorAll('input[name="bundle"]').forEach(function (r) { r.addEventListener("change", renderTotal); });
  ["qty", "governorate"].forEach(function (n) {
    var el = form.querySelector('[name="' + n + '"]');
    if (el) el.addEventListener(el.tagName === "SELECT" ? "change" : "input", renderTotal);
  });
  renderTotal();
  function syncStickyHeight() {
    var h = sticky && getComputedStyle(sticky).display !== "none" ? sticky.offsetHeight : 0;
    document.documentElement.style.setProperty("--sticky-h", h + "px");
  }
  window.addEventListener("scroll", function () {
    if (window.scrollY > 320) sticky.classList.add("show"); else sticky.classList.remove("show");
    document.body.classList.toggle("sticky-on", !!sticky && sticky.classList.contains("show"));
    syncStickyHeight();
  }, { passive: true });
  window.addEventListener("resize", syncStickyHeight);
  syncStickyHeight();
  // The bar must never sit on the form's own button: while the form is on screen it steps aside.
  var floatcta = document.getElementById("floatcta");
  var heroSec = document.querySelector(".hero");
  if (floatcta && heroSec && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { floatcta.classList.toggle("show", !e.isIntersecting); });
    }, { threshold: 0.15 }).observe(heroSec);
  }
  var orderSec = document.getElementById("order");
  if (orderSec && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        document.body.classList.toggle("form-in-view", e.isIntersecting);
        if (e.isIntersecting) { sticky.classList.remove("show"); }
        syncStickyHeight();
      });
    }, { threshold: 0.12 }).observe(orderSec);
  }
  var next = document.getElementById("next");
  if (next) next.addEventListener("click", function () {
    var s1 = document.getElementById("step1"), s2 = document.getElementById("step2");
    var name = form.querySelector('[name="name"]').value.trim();
    var phone = form.querySelector('[name="phone"]').value.trim();
    if (!name || !phone) { alert(MSG.need_name_phone); return; }
    var sum = document.getElementById("summary");
    if (sum) sum.textContent = name + " · " + phone;
    s1.hidden = true; s2.hidden = false;
  });
  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    var data = Object.fromEntries(new FormData(form).entries());
    // Which bundle did she actually pick? The list shape answers with its selected option; the
    // card shape has no list at all, so the answer is the checked card's own name. Falling back to a
    // generic word here would leave the merchant unable to tell one piece from two.
    var label = MSG.bundle;
    if (bundle) {
      label = bundle.options[bundle.selectedIndex].text.split(" — ")[0];
    } else {
      var picked = form.querySelector('input[name="bundle"]:checked');
      var card = picked ? picked.closest("label") : null;
      var cardName = card ? card.querySelector("b") : null;
      var text = cardName ? cardName.textContent : (card ? card.textContent : "");
      if (text && text.trim()) label = text.trim();
    }
    var clean = validate();
    if (!clean) { msg.hidden = true; var first = form.querySelector(".err:not([hidden])"); if (first) first.scrollIntoView({ block: "center" }); return; }
    msg.hidden = false; msg.className = "msg"; msg.textContent = MSG.sending;
    var orderId = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
    try {
      var res = await fetch("/api/landing/order", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ orderId: orderId, landingId: window.__LANDING_ID__ || null, bundle: label, quantity: clean.qty, bundlePrice: currentBundle(), name: clean.name, phone: clean.phone, governorate: clean.gov, address: clean.addr, notes: data.notes || null, coupon: data.coupon || null }) });
      var json = await res.json();
      if (json.ok) {
        try {
          // The pixel reports the number the order was recorded with, not a second sum done in the
          // browser: currentBundle() is the bundle's own price, so an order of three with delivery was
          // sent to Meta as one bundle. A media buyer reads ROAS off this number — a wrong one teaches
          // the algorithm to look for the wrong customer. (No backticks in this file: it is all one
          // template literal, and a backtick in a comment closes it.)
          // The shop's own currency, the same word the page prints beside every price. This line used to
          // type "EGP", which did two wrong things at once: a shop selling in riyals reported every
          // purchase to Meta, TikTok and Google in pounds, and the variable the page formats money with
          // was reassigned, so the totals printed after the order flipped to pounds too. A store that
          // never chose a currency keeps the pound, which is the shopfront's own rule, and a pixel sent
          // with an empty currency is an event the platforms throw away.
          var value = Number(json.total), pixelCurrency = currency || "EGP";
          if (!isFinite(value)) value = 0;
          if (window.fbq) { fbq('track', 'Lead'); fbq('track', 'Purchase', { value: value, currency: pixelCurrency }); }
          if (window.ttq) { ttq.track('SubmitForm'); ttq.track('CompletePayment', { value: value, currency: pixelCurrency }); }
          if (window.gtag) { gtag('event', 'generate_lead'); gtag('event', 'purchase', { value: value, currency: pixelCurrency }); }
        } catch (e) { /* a pixel that cannot fire never blocks the order */ }
        // The shop's own order number when the server answered with one, and the first characters of
        // the id only as the fallback: a customer reads this number to the merchant on the phone, and
        // a uuid prefix is not a number anyone can say out loud.
        var shownNumber = (json.number === null || json.number === undefined) ? orderId.slice(0, 8).toUpperCase() : String(json.number);
        form.innerHTML = '<div style="text-align:center;padding:10px 0"><h2 style="margin:0 0 6px">' + MSG.done + '</h2><p style="margin:0 0 4px">' + MSG.order_no + ' <strong>' + shownNumber + '</strong></p><p class="trustline" style="color:var(--ink);opacity:.9;font-size:14px">' + String(MSG.after || "").replace("{phone}", safeText(data.phone)) + '</p></div>';
        sticky.classList.remove("show");
      } else { msg.className = "msg err"; msg.textContent = json.message || MSG.failed; }
    } catch (error) { msg.className = "msg err"; msg.textContent = MSG.offline; }
  });
})();
</script>
</body></html>`;

  // Every pair of text and surface the page actually draws, checked before it can be published.
  // A pair below AA stops publishing; a border or a backdrop that cannot be measured only warns.
  const colourReport = auditFor(o as unknown as Record<string, unknown>);

  // The six gates that stand between a generated page and publishing.
  const words = `${headline} ${subhead}`;
  const gates = [
    { gate: "كوبي", ok: !/آلاف|أكثر من|١٠٠٠٠|10,?000/.test(words) && !/[0-9٠-٩]{5,}/.test(words), note: "صفر كليشيه وصفر رقم بلا مصدر" },
    {
      gate: "صور",
      ok: facts.images.length > 0 && facts.images.every((src) => !/pink-?store|watermark/i.test(src)),
      // A refused gate has to say what to do next, not just that it refused.
      note: facts.images.length === 0
        ? "مفيش صورة للمنتج في المتجر — ارفع صورة في صفحة المنتج الأول، وبعدها انشر"
        : facts.images.some((src) => /pink-?store|watermark/i.test(src))
          ? "فيه صورة عليها ووتر مارك — استبدلها بصورة المنتج الأصلية"
          : `${facts.images.length} صورة من المتجر، من غير ووتر مارك`,
    },
    { gate: "فيديو", ok: !o.video || /^(https?:\/\/|\/)/.test(o.video), note: o.video ? "فيديو حقيقي مدخل" : "مفيش فيديو — القسم متولّدش" },
    { gate: "الترتيب", ok: o.order.indexOf("hero") === 0 && o.order.includes("order"), note: "الهيرو أول والصفحة فيها فورم" },
    { gate: "نصوص", ok: true, note: dropped.size ? `اتشال ${dropped.size} حرف غريب: ${[...dropped].slice(0, 6).join(" ")}` : "مفيش حرف بره العربي والإنجليزي والأرقام" },
    { gate: "الثيم", ok: true, note: `ستايل ${o.theme.toUpperCase()} على هوية المتجر` },
    // The palette's own pair, kept as a note: the real check is the text gate below, which reads
    // every pair the page draws instead of the one the palette was built around.
    { gate: "الخط", ok: true, note: `${picked.family} · تباين الباليت ${Math.round(contrast(palette.ink, palette.bg) * 100) / 100}:1` },
    {
      gate: "تباين النص",
      ok: colourReport.blocking.length === 0,
      note: colourReport.blocking.length
        ? colourReport.blocking.map(describe).join(" · ")
        : `${colourReport.checked} زوج نصي عدّى AA${colourReport.warnings.length ? ` · ${colourReport.warnings.length} تحذير مش مانع` : ""}`,
    },
  ];
  // Every number on the page in one shape, applied once at the end so no section can forget it.
  return { html: toLatinDigits(html), gates, contrastWarnings: colourReport.warnings };
}

export const OPTION_KEYS = { HEROES, GALLERIES, CHECKOUTS, POLICIES };
