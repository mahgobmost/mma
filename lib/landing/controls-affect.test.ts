// Every control the editor shows must move the page. A setting that saves and changes nothing is
// worse than a missing one: the merchant picks it, sees no difference, and stops trusting the screen.
// This test renders the page twice per control - once as it ships, once with that one value changed -
// and fails if nothing in the output moved. The exceptions below are named, and each says why.
import { describe, expect, it } from "vitest";
import { renderLanding, type RenderOptions } from "./render-options";
import { applyCopyOverrides, bankFromSlots } from "./copy";
import { FIELDS, schemaDefaults, type Field } from "./schema";
import type { LandingCopy, ProductFacts } from "./product";
import { alternativeFor, describeProbe, type Value } from "./probe";
import type { StoreProduct } from "./store-products";

const facts: ProductFacts = {
  name: "سيروم فيتامين سي",
  brand: "XTStores",
  price: 699,
  wasPrice: 1300,
  currency: "ج.م",
  images: ["https://example.invalid/one.jpg", "https://example.invalid/two.jpg", "https://example.invalid/three.jpg"],
  bundles: [{ qty: 2, price: 1200, label: "قطعتين" }, { qty: 3, price: 1700, label: "تلاتة" }],
  trust: ["شحن مجاني", "الدفع عند الاستلام"],
  specs: [{ label: "الحجم", value: "٣٠ مل" }],
  inBox: ["الزجاجة"],
  governorates: ["القاهرة"],
  freeShipping: true,
  cod: true,
  returnDays: 14,
  warranty: "ضمان سنة",
  whatsapp: "201061299836",
  rating: { value: 4.7, count: 3 },
  stock: 7,
};

const copy: LandingCopy = {
  headline: "سيروم فيتامين سي — خطوة واحدة في روتينك",
  subhead: "خطوة واحدة بتحل مشكلتين",
  benefits: ["بتوحّد لون البشرة", "بتقلل البقع", "خفيف على البشرة", "بيرطّب", "بيقلل الخطوط", "مناسب كل يوم"],
  faqs: [
    { q: "بيتستخدم إزاي؟", a: "٣ نقط على بشرة نظيفة." },
    { q: "بياخد قد إيه؟", a: "٤ أسابيع." },
    { q: "ينفع مع الواقي؟", a: "أيوه." },
    { q: "الشحن بكام؟", a: "مجاني." },
  ],
  ctas: ["اطلبي دلوقتي"],
  closing: "اطلبيها النهاردة",
};

// The catalogue the picker is measured against: one row, with the id `alternativeFor` returns.
const CATALOGUE: StoreProduct[] = [
  { id: "store-product-1", name: "ساعة T Ultra حريمي بالهدايا", price: 1300, salePrice: 699, displayedPrice: 699, currency: "EGP", imageUrl: "https://example.invalid/watch.png", productUrl: "https://example.invalid/watch", active: true },
];

// A control that only shows up when something else is set: the precondition is that something.
const PRECONDITION: Record<string, Record<string, string | number | boolean | string[] | StoreProduct[]>> = {
  showCountdown: { offerEndsAt: "2027-01-10T21:00:00.000Z" },
  offerEndsAt: { showCountdown: true },
  x_details_how_title: { x_details_howto: "خطوة أولى\nخطوة تانية" },
  x_proof_quote_title: { proof: "quote" },
  x_proof_empty: { proof: "quote" },
  x_video_title: { video: "https://example.invalid/clip.mp4" },
  x_video_line: { video: "https://example.invalid/clip.mp4" },
  x_video_badge: { video: "https://example.invalid/clip.mp4" },
  videoPoster: { video: "https://example.invalid/clip.mp4" },
  // The video shape only exists once there is a clip to shape, so the guard has to supply one.
  videoLayout: { video: "https://example.invalid/clip.mp4" },
  // Same precondition: the gallery only carries a video when the store has a clip. This line was lost
  // when the file was rewritten from a tree that never had it, and the guard went red on main.
  galleryVideo: { video: "https://example.invalid/clip.mp4" },
  // The new section types: each one draws nothing until it is given something, so the guard hands it
  // that something rather than measuring a control against an empty block.
  textTitle: { textBody: "فقرة" },
  textBody: { textTitle: "عنوان" },
  imageAlt: { imageUrl: "https://example.invalid/pic.jpg" },
  imageCaption: { imageUrl: "https://example.invalid/pic.jpg" },
  sliderCaptions: { sliderUrls: "https://example.invalid/a.jpg" },
  productsTitle: { products: CATALOGUE },
  upsellName: { upsellHref: "https://example.invalid/other" },
  upsellPrice: { upsellName: "منتج تاني", upsellHref: "https://example.invalid/other" },
  upsellHref: { upsellName: "منتج تاني" },
  x_upsell_title: { upsellName: "منتج تاني", upsellHref: "https://example.invalid/other" },
  x_upsell_cta: { upsellName: "منتج تاني", upsellHref: "https://example.invalid/other" },
  x_compare_none: { compareColumn: "discount" },
  x_form_coupon: { checkout: "coupon" },
  x_form_coupon_placeholder: { checkout: "coupon" },
  x_form_step1: { checkout: "two" },
  x_form_step2: { checkout: "two" },
  x_form_next: { checkout: "two" },
  // The badge rides the struck price, and the struck price ships off: with it off there is no badge to
  // move. The precondition turns it on so the badge control is measured against a page that shows one.
  showBadge: { showWasPrice: true },
  x_shipping_policy_title_alt: { policy: "aside" },
};

// Named exceptions: controls whose work is not a page string, with the reason each is allowed.
// A value that is not a plain string: a date has to stay a date, or the control looks dead when the
// only thing wrong is the probe.
const VALUE_ALTERNATIVE: Record<string, string> = {
  offerEndsAt: "2027-02-10T21:00:00.000Z",
  // The three analytics ids are written into a `<script>` between single quotes, so the page only takes
  // one that is its provider's shape: a probe value of « زيادة» is refused, and refusing it is the
  // point. These alternatives are real ids, and they move the page.
  metaPixelId: "1234567890123456",
  tiktokPixelId: "ABCDEF12345678901234",
  ga4Id: "G-ABCD1234",
};

// Controls whose precondition is the absence of something: the page is rendered without it.
const WITHOUT: Record<string, "rating"> = {
  x_proof_empty: "rating",
};

const ALLOWED: Record<string, string> = {
  activity: "بريست: بيكتب إعدادات تانية، مابيعدّلش الصفحة بنفسه",
  orderPreset: "بيختار ترتيب ويكتبه في order — اللي بيحرّك الصفحة هو order",
  // The sold-out line prints only when the product has nothing left, which is a fact about the
  // product (`facts.stock`), not a setting. The probe renders a product with 7 in stock, so the
  // control cannot move anything — and printing it anyway would put «مش متاح دلوقتي» on a page that
  // sells.
  t_sold_out: "بيظهر بس لما المنتج يخلص — الحالة دي جاية من المخزون مش من إعداد",
};

/** A control's value, plus the context a probe needs: the picker's catalogue is not the field's value. */
type Values = Record<string, string | number | boolean | string[] | StoreProduct[]>;

function render(values: Values, factsFor = facts): string {
  const slots = applyCopyOverrides(copy, values);
  // The schema's keys are the renderer's option names, so the values are handed over as they are.
  const options = { ...values } as unknown as Partial<RenderOptions>;
  return renderLanding(factsFor, slots, bankFromSlots(slots, factsFor), options).html;
}

const noRating: ProductFacts = { ...facts, rating: undefined };

describe("every control on the screen moves the page", () => {
  it("changes the output, or is a named exception", () => {
    const defaults = schemaDefaults();
    const measured: string[] = [];
    const dead: string[] = [];

    for (const field of FIELDS) {
      if (ALLOWED[field.key]) continue;
      // The product picker only means something with a catalogue in front of it: the guard supplies
      // the shop's own row and a typed line to move away from, so a pick that changes nothing fails.
      const base: Values = {
        ...defaults,
        ...(PRECONDITION[field.key] ?? {}),
        ...(field.key === "upsellProduct" ? { upsellName: "منتج الترقية", upsellHref: "https://example.invalid/other", products: CATALOGUE } : {}),
      };
      const factsFor = WITHOUT[field.key] ? noRating : facts;
      const current: Value = (base[field.key] as Value | undefined) ?? field.value;
      const tried = VALUE_ALTERNATIVE[field.key] ?? alternativeFor(field, current);
      const before = render(base, factsFor);
      const after = render({ ...base, [field.key]: tried }, factsFor);
      if (before === after) dead.push(describeProbe(field, current, tried));
      else measured.push(field.key);
    }

    // The counts are printed, not asserted: what must hold is that nothing is dead.
    console.log(`[controls] ${measured.length} move the page · ${dead.length} do nothing · ${Object.keys(ALLOWED).length} named exceptions`);
    expect(dead).toEqual([]);
    expect(measured.length).toBeGreaterThan(100);
  });

  it("keeps every named exception to a reason", () => {
    for (const [key, reason] of Object.entries(ALLOWED)) {
      expect(FIELDS.some((field) => field.key === key), `${key} ليس إعدادًا على الشاشة`).toBe(true);
      expect(reason.trim().length).toBeGreaterThan(10);
    }
  });
});
