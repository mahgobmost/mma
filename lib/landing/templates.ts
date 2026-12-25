// The template library. Each template copies a documented structure from a public theme — the
// section order and the job each section does — and never its words, pictures, code or name on the
// published page. The card names the reference so the merchant can check it herself.
import type { RenderOptions } from "./render-options";
import { ORDER_PRESETS, type SectionKey } from "./options";

export type TemplateDoc = {
  /** The public theme this structure comes from. */
  reference: string;
  referenceUrl: string;
  /** What was taken: the section order the reference's own documentation shows. */
  sections: string[];
  /** The job each section does on the way to the order. */
  whySells: string[];
  /** What the card states about the reference, in the reference's own terms. */
  evidence: string;
};

export type Template = {
  id: string;
  name: string;
  niche: string;
  style: string;
  palette: string;
  font: string;
  options: Partial<RenderOptions>;
  doc: TemplateDoc;
};

const order = (key: keyof typeof ORDER_PRESETS): SectionKey[] => [...ORDER_PRESETS[key]!.order];

export const TEMPLATES: Template[] = [
  {
    id: "beauty-prestige-clean",
    name: "تجميل · نظيف فخم",
    niche: "تجميل وعناية",
    style: "نظيف فخم فاتح",
    palette: "navy-soft",
    font: "tajawal",
    options: {
      theme: "c", palette: "navy-soft", font: "tajawal", hero: "full", gallery: "large",
      order: order("proofFirst"), checkout: "bundleTop", buttonSize: "lg", buttonRadius: "soft",
      buttonTone: "solid", cta: "sticky", policy: "accordion", features: "icons", proof: "quote",
      faq: "accordion", footer: "wide", fontSize: 17, radius: 18, showRating: true,
    },
    doc: {
      reference: "Prestige — Maestrooo",
      referenceUrl: "https://support.maestrooo.com/article/769-prestige-demo-store-reference",
      sections: ["شريط عدّاد تنازلي فوق الهيدر", "هيرو بصور كبيرة", "قسم إثبات (تقييم المتجر)", "مميزات بأيقونات", "مواصفات", "فورم الطلب", "أسئلة شائعة", "سياسات"],
      whySells: ["العدّاد يخلق سبب للتصرف الآن", "الصورة الكبيرة تبيع المنتج قبل الكلام", "الإثبات قبل المميزات يقلل الشك", "الأسئلة بتقفل آخر اعتراض قبل الفورم"],
      evidence: "توثيق Maestrooo لديمو Prestige بيوصف استخدام عدّاد تنازلي في مجموعة الهيدر بدل شريط الإعلانات، وأقسام محتوى متحرك (Scrolling content) لعمل فواصل بصرية — يعني الترتيب مبني على توثيقهم المنشور، مش على الذاكرة.",
    },
  },
  {
    id: "beauty-impulse-bold",
    name: "تجميل · جريء عالي التباين",
    niche: "تجميل وعناية",
    style: "جريء عالي التباين",
    palette: "navy",
    font: "kufi",
    options: {
      theme: "b", palette: "navy", font: "kufi", hero: "full", gallery: "grid",
      order: order("trustFirst"), checkout: "one", buttonSize: "xl", buttonRadius: "sharp",
      buttonTone: "solid", cta: "sticky", policy: "aside", features: "cards", proof: "rating",
      faq: "accordion", footer: "wide", fontSize: 17, radius: 8, showRating: true,
    },
    doc: {
      reference: "Impulse — Archetype Themes",
      referenceUrl: "https://themes.shopify.com/themes/impulse",
      sections: ["هيرو كامل العرض", "شريط ثقة", "مميزات كروت", "تقييمات", "فورم الطلب", "أسئلة شائعة"],
      whySells: ["التباين العالي بيوقّف السكرول", "الكروت بتخلي كل ميزة قابلة للقراءة السريعة", "زرار كبير (xl) بيقلل التردد على الموبايل"],
      evidence: "Impulse بيستخدم بلوكات عالية التباين وشريط إعلانات علوي وأقسام برومو — نمط «جريء» موثّق في صفحة الثيم الرسمية على Shopify Theme Store.",
    },
  },
  {
    id: "beauty-stiletto-warm",
    name: "تجميل · دافئ عاطفي",
    niche: "تجميل وعناية",
    style: "دافئ ناعم/عاطفي",
    palette: "navy-rose",
    font: "almarai",
    options: {
      theme: "c", palette: "navy-rose", font: "almarai", hero: "split", gallery: "grid",
      order: order("proofFirst"), checkout: "bundleTop", buttonSize: "lg", buttonRadius: "pill",
      buttonTone: "solid", cta: "sticky", policy: "accordion", features: "icons", proof: "quote",
      faq: "accordion", footer: "wide", fontSize: 17, radius: 20, showRating: true,
    },
    doc: {
      reference: "Stiletto — Shopify Theme Store",
      referenceUrl: "https://themes.shopify.com/themes/stiletto/presets/stiletto",
      sections: ["هيرو نص وصورة", "إثبات (اقتباس)", "مميزات", "مواصفات", "باقات", "فورم", "أسئلة"],
      whySells: ["الصورة والنص جنب بعض بيخلق قصة مش إعلان", "الحواف الدائرية والبالِت الوردي بيقرأ «عناية» مش «بيع»", "الباقات بتزوّد قيمة السلة من غير خصم مخترع"],
      evidence: "Stiletto ثيم مدفوع على Shopify Theme Store بنمط تحريري دافئ (صور كبيرة وحواف ناعمة) — البنية مأخوذة من وصف الثيم الرسمي، والنصوص كلها من عندنا.",
    },
  },
  {
    id: "beauty-dawn-cod",
    name: "تجميل · عرض مباشر COD",
    niche: "تجميل وعناية",
    style: "عرض مباشر COD",
    palette: "navy-grey",
    font: "cairo",
    options: {
      theme: "a", palette: "navy-grey", font: "cairo", hero: "stacked", gallery: "thumbs",
      order: order("orderFirst"), checkout: "one", buttonSize: "lg", buttonRadius: "soft",
      buttonTone: "solid", cta: "repeated", policy: "footer", features: "cards", proof: "rating",
      faq: "twocol", footer: "simple", fontSize: 16, radius: 10, showRating: false,
    },
    doc: {
      reference: "Dawn — Shopify (الثيم المجاني الافتراضي)",
      referenceUrl: "https://themes.shopify.com/themes/dawn/styles/default",
      sections: ["هيرو فوق بعض", "فورم الطلب بدري", "مميزات", "مواصفات", "أسئلة عمودين", "سياسات في الفوتر"],
      whySells: ["الفورم بدري بيناسب زائر جاي من إعلان وعارف هو عايز إيه", "هيرو فوق بعض بيدّي مساحة للصور على الموبايل", "الأسئلة في عمودين بتقلل طول الصفحة"],
      evidence: "Dawn هو ثيم Shopify الافتراضي المجاني، بنيته عمود واحد وبسيط وفورم قصير — مناسب لعرض COD مباشر بدون زخرفة.",
    },
  },
  {
    id: "beauty-niacinamide-showcase",
    name: "تجميل · استعراض المحرر (نياسيناميد)",
    niche: "تجميل وعناية",
    style: "استعراض قدرات المحرر",
    palette: "navy-teal",
    font: "tajawal",
    options: {
      theme: "c", palette: "navy-teal", font: "tajawal", hero: "split", gallery: "grid",
      order: order("proofFirst"), checkout: "bundleTop", buttonSize: "lg", buttonRadius: "pill",
      buttonTone: "solid", cta: "sticky", policy: "accordion", features: "icons", proof: "rating",
      faq: "twocol", footer: "wide", fontSize: 17, radius: 18, showRating: true,
      containerWidth: 1120, sectionPad: 30, featuresColumns: 3,
      lineColor: "#dbe6e1", panelColor: "#ffffff", softColor: "#f1f6f3", linkColor: "#0f5f4a",
      accentColor: "#0f5f4a", badgeColor: "#0f5f4a", inkColor: "#12211c", bgColor: "#fbfdfc",
      h1LineHeight: 1.35, h1Spacing: 0, subLineHeight: 1.75, btnHoverColor: "#0b4636",
    },
    doc: {
      reference: "Prestige — Maestrooo (بنية موثّقة) + Dawn لمسار COD",
      referenceUrl: "https://support.maestrooo.com/article/769-prestige-demo-store-reference",
      sections: ["هيرو نص وصورة", "عدّاد تنازلي بتاريخ محدد", "شارة خصم محسوبة من السعرين", "إثبات (تقييم المتجر أو حالته الفاضية)", "المكوّنات", "طريقة الاستخدام", "اللي تتوقعه", "الضمان والاستبدال", "الباندلات", "الأسئلة", "CTA نهائي"],
      whySells: ["الهوك جنب الصورة يخلي أول شاشة تقرا المنتج والسعر", "العدّاد بتاريخ حقيقي يخلق سبب للتصرف", "المكوّنات قبل الوعود بتبني ثقة بلا ادعاء طبي", "الأسئلة في عمودين بتقصّر الصفحة وتقفل الاعتراضات"],
      evidence: "البنية مأخوذة من توثيق Maestrooo لديمو Prestige (عدّاد تنازلي في الهيدر + أقسام محتوى متسلسلة) ومن مسار Dawn المباشر للفورم البدري؛ النصوص والصور من عندنا والمنتج معلَّم «نموذج توضيحي».",
    },
  },
];

export const TEMPLATE_NICHES = [...new Set(TEMPLATES.map((t) => t.niche))];
