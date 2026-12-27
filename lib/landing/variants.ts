// Ready-made pages, one press each.
//
// A variant is not a sentence: it is a whole page the merchant can publish as it lands — the settings
// that shape it and the words it prints. The words are Egyptian Arabic written for a shopkeeper who
// sells cash on delivery, not a translation of an English template, and they carry no numbers at all:
// every figure on the page comes from the store's own product data, so a variant can never invent a
// price, a rating or a count.
import type { SectionKey } from "./options";

export type PageVariant = {
  key: string;
  label: string;
  /** What this page is for, in the merchant's own words. */
  note: string;
  /** The settings the page ships with. */
  settings: Record<string, string | number | boolean | string[]>;
  /** The words it prints: the schema's own `t_*` and `x_*` keys. */
  texts: Record<string, string>;
};

export const PAGE_VARIANTS: PageVariant[] = [
  {
    key: "direct",
    label: "عرض مباشر",
    note: "أقصر طريق: السعر والعرض والزرار — للترافيك اللي جاي من إعلان",
    settings: { orderPreset: "shortPath", hero: "full", proof: "quote", faq: "accordion", cta: "sticky" },
    texts: {
      t_headline: "وصل حديثًا وبسعر يفرّح",
      t_subhead: "بتشوفيه قبل ما تدفعي — والدفع عند الاستلام",
      t_cta: "اطلبي دلوقتي",
      t_b1: "بيوصل لباب البيت",
      t_b2: "بتفتحيه وتتفرجي عليه الأول",
      t_b3: "لو مش عاجبك ترجعيه",
      t_faq1q: "الدفع إزاي؟",
      t_faq1a: "بتدفعي للمندوب لما يوصلك، بعد ما تشوفي الطلب.",
      t_closing: "اطلبي وادفعي لما يوصلك.",
    },
  },
  {
    key: "doubt",
    label: "شيل الشك",
    note: "للترافيك اللي بيسأل قبل ما يشتري: الأسئلة والضمان قبل الفورم",
    settings: { orderPreset: "faqFirst", proof: "rating", faq: "accordion", policy: "aside" },
    texts: {
      t_headline: "قبل ما تطلبي، دي الإجابات",
      t_subhead: "كل حاجة بتتسأل عنها قبل الطلب — من غير كلام كبير",
      t_cta: "كمّلي طلبك",
      t_b1: "الاستبدال متاح لو المقاس مش مظبوط",
      t_b2: "المندوب بيستنى لما تتأكدي",
      t_b3: "بنتكلم معاكي قبل الشحن",
      t_faq1q: "ينفع أستبدله؟",
      t_faq1a: "أيوه، خلال المدة المكتوبة في سياسة الاستبدال فوق.",
      t_closing: "أي سؤال قبل الطلب، كلّمينا.",
    },
  },
  {
    key: "proof",
    label: "الدليل الأول",
    note: "التقييمات فوق: لما يكون عندك تقييم حقيقي على المتجر",
    settings: { orderPreset: "proofFirst", proof: "rating", showRating: true },
    texts: {
      t_headline: "اللي جربه قال إيه",
      t_subhead: "تقييمات المتجر زي ما هي، من غير كلام من عندنا",
      t_cta: "اطلبي زي اللي جربه",
      t_b1: "تقييم من ناس اشترت فعلًا",
      t_b2: "بترجعي له بعد ما تجربيه",
      t_b3: "بتحكمي بنفسك",
      t_faq1q: "التقييم ده منين؟",
      t_faq1a: "من صفحة المنتج على المتجر، ونفس الرقم زي ما هو.",
      t_closing: "جربيه وقرري.",
    },
  },
  {
    key: "bundle",
    label: "الباقات أول",
    note: "لما تكون الباقات أوفر: المقارنة والترقية فوق الفورم",
    settings: { orderPreset: "orderFirst", checkout: "bundleTop", compareColumn: "unit", showSinglePiece: true },
    texts: {
      t_headline: "كل ما تاخدي أكتر، القطعة تطلع أرخص",
      t_subhead: "الباقات جاهزة فوق، وبتشوفي سعر القطعة في كل واحدة",
      t_cta: "اختاري باقتك",
      t_b1: "سعر القطعة بيقل مع الباقة",
      t_b2: "شحن واحد للطلب كله",
      t_b3: "تقدرى تفتحي الباقة قبل الدفع",
      t_faq1q: "أنهي باقة أوفر؟",
      t_faq1a: "شوفي عمود سعر القطعة في المقارنة — الأقل هو الأوفر.",
      t_closing: "اختاري اللي يناسبك.",
    },
  },
  {
    key: "whatsin",
    label: "إيه اللي في العلبة",
    note: "لما المنتج محتاج يتشرح: العلبة والمواصفات قبل السعر",
    settings: { orderPreset: "boxFirst", gallery: "grid" },
    texts: {
      t_headline: "اعرفي بالظبط هتوصلك إيه",
      t_subhead: "العلبة والمواصفات مكتوبة، من غير مفاجآت",
      t_cta: "اطلبي العلبة",
      t_b1: "كل حاجة في العلبة مكتوبة",
      t_b2: "المواصفات من صفحة المنتج",
      t_b3: "بتوصلك زي ما هي",
      t_faq1q: "العلبة فيها إيه؟",
      t_faq1a: "كل اللي مكتوب في قسم العلبة فوق، من غير زيادة.",
      t_closing: "شوفيها، وبعدين قرري.",
    },
  },
  {
    key: "trust",
    label: "الثقة والضمان",
    note: "للطلب الكبير أو الغالي: الضمان والسياسات قبل الزرار",
    settings: { orderPreset: "trustFirst", policy: "accordion", footer: "wide" },
    texts: {
      t_headline: "بتطلبي وانت مطمنة",
      t_subhead: "ضمان واستبدال وسياسات مكتوبة، مش كلام",
      t_cta: "اطلبي وانت مطمنة",
      t_b1: "الضمان مكتوب قبل الطلب",
      t_b2: "الاستبدال له مدة واضحة",
      t_b3: "بنتكلم معاكي قبل الشحن",
      t_faq1q: "الضمان بيغطي إيه؟",
      t_faq1a: "اللي مكتوب في قسم الضمان فوق، ومن غير زيادة.",
      t_closing: "الدفع عند الاستلام — بتشوفيها قبل ما تدفعي.",
    },
  },
  {
    key: "expensive",
    label: "منتج غالي",
    note: "للطلب الكبير: الضمان والسياسات والمواصفات قبل الزرار، والزرار كبير",
    settings: { orderPreset: "trustFirst", policy: "accordion", buttonSize: "xl", radius: 16, containerWidth: 1000 },
    texts: {
      t_headline: "حاجة تفضل معاك سنين",
      t_subhead: "الضمان والمواصفات والسياسات مكتوبة قبل ما تدفعي",
      t_cta: "اطلبي وانت مطمنة",
      t_b1: "الضمان مكتوب بالتفصيل",
      t_b2: "المواصفات من صفحة المنتج",
      t_b3: "بنتكلم معاكي قبل الشحن",
      t_faq1q: "لو حصل مشكلة بعد الاستلام؟",
      t_faq1a: "الضمان بيغطي اللي مكتوب في قسمه فوق، وبنمشي على المكتوب.",
      t_closing: "بتشوفيها قبل ما تدفعي.",
    },
  },
  {
    key: "cheap",
    label: "منتج رخيص",
    note: "للطلب السريع من غير تفكير: صورة وسعر وزرار، وأقصر طريق للفورم",
    settings: { orderPreset: "shortPath", hero: "full", buttonSize: "xl", buttonRadius: "pill", askAddress: false },
    texts: {
      t_headline: "سعر يخليك تجربي",
      t_subhead: "اطلبيها وادفعي لما توصلك",
      t_cta: "اطلبيها دلوقتي",
      t_b1: "من غير أي تحويل",
      t_b2: "بتدفعي للمندوب",
      t_b3: "بتوصلك على عنوانك",
      t_faq1q: "محتاجة أدفع قبل؟",
      t_faq1a: "لأ، الدفع عند الاستلام بعد ما توصلك.",
      t_closing: "جرّبيها، مش هتخسري حاجة.",
    },
  },
  {
    key: "quantity",
    label: "عرض كمية",
    note: "لما القطعة الزيادة هي اللي بتكسب: الباقات والمقارنة وسعر القطعة",
    settings: { orderPreset: "orderFirst", checkout: "bundleTop", compareColumn: "unit", showSinglePiece: true, featuresColumns: 3 },
    texts: {
      t_headline: "خدي القطعة الزيادة بفرق بسيط",
      t_subhead: "قارني سعر القطعة في كل باقة قبل ما تختاري",
      t_cta: "اختاري باقتك",
      t_b1: "سعر القطعة بيقل مع الباقة",
      t_b2: "شحن واحد للطلب كله",
      t_b3: "الاختيار قدامك في الفورم",
      t_faq1q: "ينفع أخلط الباقات؟",
      t_faq1a: "بتختاري باقة واحدة، وبتشوفي سعرها في الفورم قبل الإرسال.",
      t_closing: "الباقة الأوفر مكتوبة في المقارنة.",
    },
  },
  {
    key: "newcomer",
    label: "منتج جديد مش معروف",
    note: "للحاجة اللي محدش يعرفها: تشرحه الأول — العلبة والمواصفات والاستخدام",
    settings: { orderPreset: "boxFirst", gallery: "grid", faq: "twocol", proof: "quote" },
    texts: {
      t_headline: "حاجة جديدة، مشروحة من الأول",
      t_subhead: "إيه هي، وبترجع بإيه، وإيه اللي في العلبة — قبل أي كلام عن السعر",
      t_cta: "اعرفيها واطلبيها",
      t_b1: "شرح من غير كلام كبير",
      t_b2: "المواصفات مكتوبة",
      t_b3: "العلبة موضحة",
      t_faq1q: "دي بتعمل إيه بالظبط؟",
      t_faq1a: "الشرح والمواصفات فوق، واللي في العلبة مكتوب بالتفصيل.",
      t_closing: "اقريها براحتك، وبعدين قرري.",
    },
  },
  {
    key: "social",
    label: "إثبات اجتماعي",
    note: "لما يكون عندك تقييم حقيقي: التقييمات والأسئلة قبل الفورم",
    settings: { orderPreset: "proofFirst", proof: "rating", showRating: true, faq: "accordion" },
    texts: {
      t_headline: "اللي اشترى قال إيه",
      t_subhead: "تقييم المتجر زي ما هو، وأسئلة الناس قبل الطلب",
      t_cta: "اطلبي زي اللي جربه",
      t_b1: "تقييم من ناس اشترت",
      t_b2: "أسئلة حقيقية متكررة",
      t_b3: "بترجعي للتقييم بنفسك",
      t_faq1q: "التقييم ده منين؟",
      t_faq1a: "من صفحة المنتج على المتجر، ونفس الرقم من غير زيادة.",
      t_closing: "شوفي التقييم، وبعدين قرري.",
    },
  },
  {
    key: "gift",
    label: "هدية",
    note: "للشراء لحد تاني: التغليف والاستبدال والعنوان بالتفصيل",
    settings: { orderPreset: "faqFirst", checkout: "one", askAddress: true, policy: "aside", footer: "wide" },
    texts: {
      t_headline: "هدية توصل باسمك",
      t_subhead: "بتكتبي عنوان اللي هيوصله، والمندوب بيتفق معاه على التسليم",
      t_cta: "ابعتيها هدية",
      t_b1: "العنوان عنوان اللي هيستلم",
      t_b2: "تقدر تكتب ملاحظة مع الطلب",
      t_b3: "الاستبدال متاح لو مش عاجبته",
      t_faq1q: "ينفع أكتب اسمها على الطلب؟",
      t_faq1a: "أيوه، خانة الملاحظات في الفورم بتوصلنا زي ما كتبتها.",
      t_closing: "الدفع عند الاستلام، والعنوان بيتأكد قبل الشحن.",
    },
  },
  {
    key: "timed",
    label: "عرض مؤقت",
    note: "العدّاد وسطر المخزون بيظهروا بس لما المتجر يبعت رقم مخزون أو التاجر يحط تاريخ نهاية — من غيرهم النسخة عرض عادي مش ادّعاء",
    settings: { orderPreset: "orderFirst", showCountdown: true, showStock: true, checkout: "one", buttonSize: "xl" },
    texts: {
      t_headline: "عرض له ميعاد",
      t_subhead: "لو العرض له آخر ميعاد أو كمية محددة، بينهم هنا على الصفحة",
      t_cta: "الحقي العرض",
      t_b1: "الميعاد مكتوب على الصفحة",
      t_b2: "الكمية بتظهر لما المتجر يبعتها",
      t_b3: "الدفع عند الاستلام",
      t_faq1q: "العرض بيخلص إمتى؟",
      t_faq1a: "الميعاد المكتوب فوق هو اللي بنمشي عليه، ولو مش مكتوب يبقى العرض عادي.",
      t_closing: "اطلبي قبل ما الميعاد يخلص.",
    },
  }];

export const PAGE_VARIANTS_MAP: Record<string, PageVariant> = Object.fromEntries(PAGE_VARIANTS.map((variant) => [variant.key, variant]));

export function pageVariant(key: string): PageVariant | undefined {
  return PAGE_VARIANTS_MAP[key];
}

/** The sections a variant cannot switch on by itself: they need a file or a link only the merchant has. */
export const VARIANT_NEEDS_MERCHANT_DATA: SectionKey[] = [
  // A variant is settings and words. These sections print something only the merchant has: his own
  // clip, his second product, his pictures, his store's catalogue, his HTML, his categories, his words.
  "video",
  "upsell",
  "products",
  "productList",
  "featured",
  "categories",
  "image",
  "slider",
  "html",
  "text",
];
