// The template changed and nobody noticed.
//
// A published page keeps its own finished HTML, so a fix to the template never reaches a page published
// before it. `RENDER_VERSION` is what makes the «أعد نشر» button appear — and it had not moved since it
// was introduced, so every page carried the same stamp, nothing looked stale, and the currency-pixel fix
// sat in the repository while thirty live pages ran the old code. We found that by accident.
//
// This is the automatic version of that discovery: the page is rendered from a fixed sample on every
// `check`, and if the HTML comes out different while the stamp is the same, this test fails and says what
// to do. Bump `RENDER_VERSION` and add the new hash here — in the same commit as the template change.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { DEFAULT_OPTIONS, renderLanding, type RenderOptions } from "./render-options";
import type { LandingCopy, ProductFacts } from "./product";
import { RENDER_VERSION } from "./render-version";

/** The sample every fingerprint is taken from. Changing it changes the hash, which is the point. */
const facts: ProductFacts = {
  name: "سيروم فيتامين سي",
  brand: "XTStores",
  price: 349,
  wasPrice: 449,
  currency: "ج.م",
  images: ["https://example.invalid/one.jpg"],
  bundles: [{ qty: 2, price: 629, label: "قطعتين" }],
  trust: ["شحن مجاني"],
  specs: [{ label: "الحجم", value: "٣٠ مل" }],
  inBox: ["الزجاجة"],
  governorates: ["القاهرة"],
  freeShipping: true,
} as ProductFacts;

const copy: LandingCopy = {
  headline: "سيروم فيتامين سي — خطوة واحدة في روتينك",
  subhead: "خطوة واحدة بتحل مشكلتين",
  benefits: ["بتوحّد لون البشرة"],
  faqs: [{ q: "بيتستخدم إزاي؟", a: "٣ نقط على بشرة نظيفة." }],
  ctas: ["اطلبي دلوقتي"],
  closing: "اطلبيها النهاردة",
} as LandingCopy;

const bank = { headline: ["سيروم"], subhead: ["خطوة"], offer: ["٣٤٩"], cta: ["اطلبي دلوقتي"], trust: ["شحن مجاني"], closing: ["اطلبيها"] };

const options: RenderOptions = { ...DEFAULT_OPTIONS, order: ["hero", "features", "order", "faq"] };

/**
 * Every template the stamp has named, and the HTML that template produced.
 *
 * Appending is how a template change is recorded: bump `RENDER_VERSION`, run the test, paste the hash it
 * prints. The list is the history of what each stamp means, so a page stamped `2026-12-31.1` can be read
 * as «the page from before the currency fix» rather than as an opaque string.
 */
const TEMPLATES: Array<{ version: string; fingerprint: string }> = [
  // The list starts here, with the build that introduced the guard. The page stamped 2026-12-31.1 was
  // made by the template before the currency fix, and its HTML is not reproducible from this code — the
  // point of the guard is that the next change cannot slip through the same way this one did.
  { version: "2026-12-31.2", fingerprint: "ce2cb806511c746c" },
  // The struck price and its badge ship off, and print only on a stated price that is really higher.
  { version: "2026-12-31.3", fingerprint: "324f757c8516ade8" },
  // The shop's type scale and frames, from one set of tokens for every theme.
  { version: "2026-12-31.4", fingerprint: "1cc2ceb16485db4e" },
  // The template stops promising a returns window, a warranty and a delivery time the merchant never set:
  // those lines came out of the badges and the footer, which is a change in the rendered page.
  { version: "2026-12-31.5", fingerprint: "7d862d04dac4c7be" },
  // سعر مجهول بقى null مش صفر: شريط السعر وbundlePrice كانوا بيبعتوا 0 للعميل، والمقارنتين بقت أرقام صريحة.
  { version: "2026-12-31.6", fingerprint: "f536c73798ffea66" },
];

function hash(html: string): string {
  return createHash("sha256").update(html).digest("hex").slice(0, 16);
}

const rendered = renderLanding(facts, copy, bank, options);
const current = hash(rendered.html);

describe("بصمة القالب", () => {
  it("نفس المدخل بيدي نفس الـHTML — وإلا البصمة مش حارس", () => {
    // A timestamp or a random id in the output would make this test fail every run for no reason.
    expect(hash(renderLanding(facts, copy, bank, options).html)).toBe(current);
  });

  it("القالب الحالي هو آخر قالب متسجل", () => {
    const last = TEMPLATES[TEMPLATES.length - 1];
    expect(last?.version).toBe(RENDER_VERSION);
    // The hash printed here is what goes in TEMPLATES when the template changes on purpose.
    expect(
      last?.fingerprint,
      `القالب اتغيّر. لو التغيير مقصود: ارفع RENDER_VERSION في lib/landing/render-version.ts، وحدّث آخر بصمة هنا لـ${current}.`,
    ).toBe(current);
  });

  it("كل نسخة في السجل ليها بصمة واحدة، ومفيش نسخة مكررة", () => {
    const versions = TEMPLATES.map((entry) => entry.version);
    expect(new Set(versions).size).toBe(versions.length);
  });
});
