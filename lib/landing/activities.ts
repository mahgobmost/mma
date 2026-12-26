// One preset per activity: the merchant says what she sells and the whole page starts from settings
// that fit that trade — colours, font, order and copy slots in one pick. A preset only supplies
// defaults: anything she changes afterwards wins, and nothing here invents a product fact.
import type { RenderOptions } from "./render-options";
import { ORDER_PRESETS, type SectionKey } from "./options";

export type ActivityKey =
  | "beauty"
  | "fashion"
  | "watches"
  | "electronics"
  | "kids"
  | "home"
  | "perfume"
  | "supplements"
  | "sports"
  | "gifts";

export type Activity = {
  key: ActivityKey;
  label: string;
  /** أمثلة اللي بيتباع في النشاط — للعرض في شاشة الاختيار بس */
  examples: string;
  /** الحجّة اللي الصفحة تبدأ بيها */
  angle: string;
  /** الاعتراضات اللي الصفحة لازم تجاوب عليها */
  objections: string[];
  defaults: Partial<RenderOptions>;
};

const order = (key: keyof typeof ORDER_PRESETS): SectionKey[] => [...ORDER_PRESETS[key]!.order];

export const ACTIVITIES: Activity[] = [
  {
    key: "beauty",
    label: "تجميل وعناية",
    examples: "سكين كير · مكياج · عناية بالشعر",
    angle: "النتيجة والمكوّنات وطريقة الاستخدام، وصور قريبة",
    objections: ["ينفع للبشرة الحساسة؟", "بيبان بعد قد إيه؟", "أصلي ولا تقليد؟"],
    defaults: {
      theme: "c", font: "tajawal", palette: "wine", hero: "full", gallery: "large",
      order: order("proofFirst"), checkout: "bundleTop", buttonSize: "lg", buttonRadius: "pill",
      buttonTone: "solid", cta: "sticky", policy: "accordion", features: "icons", proof: "quote",
      faq: "accordion", footer: "wide", fontSize: 17, radius: 18, showRating: true,
      headlineIndex: 0, subheadIndex: 0, offerIndex: 1, ctaIndex: 0, trustIndex: 0, closingIndex: 0,
    },
  },
  {
    key: "fashion",
    label: "أزياء وملابس",
    examples: "فساتين · أطقم · محجبات",
    angle: "المقاس والخامة وطريقة اللبس، والصورة الكبيرة الأول",
    objections: ["المقاس مضبوط؟", "اللون زي الصورة؟", "الاستبدال إزاي؟"],
    defaults: {
      theme: "c", font: "cairo", palette: "sand", hero: "full", gallery: "grid",
      order: order("proofFirst"), checkout: "two", buttonSize: "lg", buttonRadius: "soft",
      buttonTone: "solid", cta: "sticky", policy: "aside", features: "icons", proof: "rating",
      faq: "accordion", footer: "simple", fontSize: 16, radius: 14, showRating: true,
      headlineIndex: 1, subheadIndex: 0, offerIndex: 0, ctaIndex: 1, trustIndex: 1, closingIndex: 0,
    },
  },
  {
    key: "watches",
    label: "ساعات",
    examples: "ساعات ذكية · ساعات كلاسيك",
    angle: "المواصفات والبطارية والضمان قبل أي حاجة",
    objections: ["البطارية تقعد قد إيه؟", "الضمان كام؟", "بتتبدل لو مش عاجبتها؟"],
    defaults: {
      theme: "b", font: "cairo", palette: "navy", hero: "full", gallery: "thumbs",
      order: order("specsFirst"), checkout: "one", buttonSize: "lg", buttonRadius: "soft",
      buttonTone: "solid", cta: "sticky", policy: "accordion", features: "cards", proof: "rating",
      faq: "accordion", footer: "wide", fontSize: 16, radius: 12, showRating: true,
      headlineIndex: 0, subheadIndex: 0, offerIndex: 0, ctaIndex: 0, trustIndex: 0, closingIndex: 0,
    },
  },
  {
    key: "electronics",
    label: "إلكترونيات",
    examples: "سماعات · إكسسوارات موبايل · أجهزة صغيرة",
    angle: "المواصفات والاستخدام اليومي والضمان",
    objections: ["بيشتغل مع إيه؟", "الضمان", "الشحن والاستبدال"],
    defaults: {
      theme: "b", font: "ibm-plex-sans-arabic", palette: "charcoal", hero: "split", gallery: "grid",
      order: order("specsFirst"), checkout: "one", buttonSize: "lg", buttonRadius: "sharp",
      buttonTone: "solid", cta: "sticky", policy: "accordion", features: "cards", proof: "rating",
      faq: "twocol", footer: "wide", fontSize: 16, radius: 8, showRating: true,
      headlineIndex: 1, subheadIndex: 1, offerIndex: 0, ctaIndex: 0, trustIndex: 0, closingIndex: 1,
    },
  },
  {
    key: "kids",
    label: "مستلزمات أطفال",
    examples: "ألعاب تعليمية · مستلزمات مواليد",
    angle: "الأمان وسن الطفل والقيمة التعليمية",
    objections: ["آمن للسن ده؟", "الخامة إيه؟", "بيتكسر بسرعة؟"],
    defaults: {
      theme: "b", font: "almarai", palette: "teal", hero: "full", gallery: "grid",
      order: order("faqFirst"), checkout: "two", buttonSize: "lg", buttonRadius: "pill",
      buttonTone: "solid", cta: "sticky", policy: "accordion", features: "cards", proof: "quote",
      faq: "accordion", footer: "wide", fontSize: 17, radius: 18, showRating: true,
      headlineIndex: 2, subheadIndex: 0, offerIndex: 1, ctaIndex: 1, trustIndex: 1, closingIndex: 0,
    },
  },
  {
    key: "home",
    label: "أدوات منزلية",
    examples: "تنظيم · مفارش · إضاءة",
    angle: "الخامة والمقاس والاستخدام اليومي",
    objections: ["المقاس؟", "بيتبهدل بسرعة؟", "الشحن للدور؟"],
    defaults: {
      theme: "a", font: "almarai", palette: "sand", hero: "split", gallery: "grid",
      order: order("boxFirst"), checkout: "one", buttonSize: "lg", buttonRadius: "soft",
      buttonTone: "solid", cta: "repeated", policy: "aside", features: "cards", proof: "rating",
      faq: "accordion", footer: "simple", fontSize: 16, radius: 10, showRating: true,
      headlineIndex: 0, subheadIndex: 2, offerIndex: 0, ctaIndex: 0, trustIndex: 2, closingIndex: 0,
    },
  },
  {
    key: "perfume",
    label: "عطور",
    examples: "عطور حريمي ورجالي · بخور",
    angle: "الثبات والفوحان وحجم الزجاجة",
    objections: ["بيقعد كام ساعة؟", "ريحته تقيلة؟", "أصلي؟"],
    defaults: {
      theme: "c", font: "noto-kufi-arabic", palette: "honey", hero: "full", gallery: "large",
      order: order("proofFirst"), checkout: "bundleTop", buttonSize: "lg", buttonRadius: "soft",
      buttonTone: "solid", cta: "sticky", policy: "accordion", features: "icons", proof: "quote",
      faq: "accordion", footer: "wide", fontSize: 17, radius: 16, showRating: true,
      headlineIndex: 1, subheadIndex: 1, offerIndex: 1, ctaIndex: 0, trustIndex: 0, closingIndex: 1,
    },
  },
  {
    key: "supplements",
    label: "مكمّلات",
    examples: "فيتامينات · بروتين",
    angle: "المكوّن والجرعة والمصدر، بلا أي وعد علاجي",
    objections: ["آمن؟", "الجرعة إيه؟", "مصدره إيه؟"],
    defaults: {
      theme: "a", font: "ibm-plex-sans-arabic", palette: "charcoal", hero: "split", gallery: "grid",
      order: order("trustFirst"), checkout: "one", buttonSize: "lg", buttonRadius: "soft",
      buttonTone: "solid", cta: "repeated", policy: "accordion", features: "icons", proof: "quote",
      faq: "twocol", footer: "wide", fontSize: 16, radius: 12, showRating: false,
      headlineIndex: 2, subheadIndex: 1, offerIndex: 0, ctaIndex: 1, trustIndex: 0, closingIndex: 2,
    },
  },
  {
    key: "sports",
    label: "رياضة",
    examples: "أدوات تمرين · ملابس رياضة",
    angle: "الأداء والتحمّل وإزاي تستخدميه",
    objections: ["ينفع للمبتدئين؟", "الخامة؟", "بيتحمل؟"],
    defaults: {
      theme: "b", font: "cairo", palette: "navy", hero: "split", gallery: "grid",
      order: order("shortPath"), checkout: "one", buttonSize: "xl", buttonRadius: "soft",
      buttonTone: "solid", cta: "sticky", policy: "aside", features: "cards", proof: "rating",
      faq: "accordion", footer: "simple", fontSize: 16, radius: 10, showRating: true,
      headlineIndex: 1, subheadIndex: 0, offerIndex: 0, ctaIndex: 0, trustIndex: 1, closingIndex: 1,
    },
  },
  {
    key: "gifts",
    label: "هدايا",
    examples: "بوكسات هدايا · إكسسوارات",
    angle: "البوكس إيه اللي جواه ولمين ينفع",
    objections: ["جواه إيه بالظبط؟", "التغليف؟", "ينفع هدية؟"],
    defaults: {
      theme: "c", font: "tajawal", palette: "honey", hero: "full", gallery: "grid",
      order: order("boxFirst"), checkout: "bundleTop", buttonSize: "lg", buttonRadius: "pill",
      buttonTone: "solid", cta: "sticky", policy: "accordion", features: "icons", proof: "quote",
      faq: "accordion", footer: "wide", fontSize: 17, radius: 16, showRating: true,
      headlineIndex: 2, subheadIndex: 2, offerIndex: 1, ctaIndex: 1, trustIndex: 1, closingIndex: 0,
    },
  },
];

export const ACTIVITY_MAP: Record<string, Activity> = Object.fromEntries(ACTIVITIES.map((a) => [a.key, a]));

/**
 * The activity's defaults with the merchant's own choices laid on top. An unknown activity changes
 * nothing, so a bad key can never silently restyle a page.
 */
/** The preset's own defaults, for the moment the merchant picks it: the pick is the instruction. */
export function presetDefaults(activity: string | null | undefined): Record<string, unknown> {
  const preset = activity ? ACTIVITY_MAP[activity] : undefined;
  return preset ? { ...(preset.defaults as Record<string, unknown>) } : {};
}

export function applyActivity<T extends Record<string, unknown>>(activity: string | null | undefined, values: T): T & { activity?: string } {
  const preset = activity ? ACTIVITY_MAP[activity] : undefined;
  if (!preset) return { ...values };
  return { ...(preset.defaults as Record<string, unknown>), ...values } as unknown as T & { activity?: string };
}
