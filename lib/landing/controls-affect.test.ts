// Every control the editor shows must move the page. A setting that saves and changes nothing is
// worse than a missing one: the merchant picks it, sees no difference, and stops trusting the screen.
// This test renders the page twice per control - once as it ships, once with that one value changed -
// and fails if nothing in the output moved. The exceptions below are named, and each says why.
import { describe, expect, it } from "vitest";
import { renderLanding, type RenderOptions } from "./render-options";
import { applyCopyOverrides, bankFromSlots } from "./copy";
import { FIELDS, schemaDefaults, type Field } from "./schema";
import type { LandingCopy, ProductFacts } from "./product";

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

// A control that only shows up when something else is set: the precondition is that something.
const PRECONDITION: Record<string, Record<string, string | number | boolean | string[]>> = {
  showCountdown: { offerEndsAt: "2027-01-10T21:00:00.000Z" },
  offerEndsAt: { showCountdown: true },
  x_details_how_title: { x_details_howto: "خطوة أولى\nخطوة تانية" },
  x_proof_quote_title: { proof: "quote" },
  x_proof_empty: { proof: "quote" },
  x_video_title: { video: "https://example.invalid/clip.mp4" },
  x_video_line: { video: "https://example.invalid/clip.mp4" },
  x_video_badge: { video: "https://example.invalid/clip.mp4" },
  x_form_coupon: { checkout: "coupon" },
  x_form_coupon_placeholder: { checkout: "coupon" },
  x_form_step1: { checkout: "two" },
  x_form_step2: { checkout: "two" },
  x_form_next: { checkout: "two" },
  x_shipping_policy_title_alt: { policy: "aside" },
};

// Named exceptions: controls whose work is not a page string, with the reason each is allowed.
// A value that is not a plain string: a date has to stay a date, or the control looks dead when the
// only thing wrong is the probe.
const VALUE_ALTERNATIVE: Record<string, string> = {
  offerEndsAt: "2027-02-10T21:00:00.000Z",
};

// Controls whose precondition is the absence of something: the page is rendered without it.
const WITHOUT: Record<string, "rating"> = {
  x_proof_empty: "rating",
};

const ALLOWED: Record<string, string> = {
  activity: "بريست: بيكتب إعدادات تانية، مابيعدّلش الصفحة بنفسه",
  orderPreset: "بيختار ترتيب ويكتبه في order — اللي بيحرّك الصفحة هو order",
};

type Values = Record<string, string | number | boolean | string[]>;

function render(values: Values, factsFor = facts): string {
  const slots = applyCopyOverrides(copy, values);
  // The schema's keys are the renderer's option names, so the values are handed over as they are.
  const options = { ...values } as unknown as Partial<RenderOptions>;
  return renderLanding(factsFor, slots, bankFromSlots(slots, factsFor), options).html;
}

const noRating: ProductFacts = { ...facts, rating: undefined };

function alternative(field: Field, current: string | number | boolean | string[]): string | number | boolean | string[] {
  const fixed = VALUE_ALTERNATIVE[field.key];
  if (fixed !== undefined) return fixed;
  switch (field.type) {
    case "select": {
      const options = (field.options ?? []).map((option) => option.value);
      const at = options.indexOf(String(current));
      const next = options[(at + 1) % options.length];
      return next ?? current;
    }
    case "range":
      return current === field.max ? (field.min ?? 0) : (field.max ?? current);
    case "toggle":
      return !current;
    case "color":
      return "#123456";
    case "order": {
      const list = Array.isArray(current) ? current : [];
      const first = list[0];
      const second = list[1];
      return first !== undefined && second !== undefined ? [second, first, ...list.slice(2)] : current;
    }
    default:
      return `${String(current)} زيادة`;
  }
}

describe("every control on the screen moves the page", () => {
  it("changes the output, or is a named exception", () => {
    const defaults = schemaDefaults();
    const measured: string[] = [];
    const dead: string[] = [];

    for (const field of FIELDS) {
      if (ALLOWED[field.key]) continue;
      const base = { ...defaults, ...(PRECONDITION[field.key] ?? {}) };
      const factsFor = WITHOUT[field.key] ? noRating : facts;
      const before = render(base, factsFor);
      const changed = { ...base, [field.key]: alternative(field, base[field.key] ?? field.value) };
      const after = render(changed, factsFor);
      if (before === after) dead.push(field.key);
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
