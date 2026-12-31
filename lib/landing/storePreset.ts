// The store's own settings, in one object.
//
// The merchant asked for his real EasyOrders settings to be applied to the landing editor: colours,
// fonts, logo, shipping by governorate, payment, currency, policies, WhatsApp and the pixels. The
// inventory of the real store arrived on 26 December, so most of this is read from the store and says
// so. Anything the store does not state stays empty and marked: an empty value is «not known», never
// «zero», and a warranty is never invented.
//
// Replace the VALUES here and nothing else: the palette, the three suggestions and the default font
// all read this object, so a change to the store lands without touching the editor, the schema or the
// renderer.

export type StorePreset = {
  /** Where the values came from, per part. «temporary» means the store has not been read for it. */
  source: "temporary" | "easyorders" | "merchant";
  readAt: string | null;
  sources: Record<string, "temporary" | "easyorders" | "merchant" | "product_page">;
  storeName: string;
  logoUrl: string | null;
  currency: string;
  colors: {
    /** The button and the ink of the brand. */
    accent: string;
    /** The page behind the cards. */
    page: string;
    /** The card and panel behind the text. */
    panel: string;
    /** The body text. */
    ink: string;
    /** The struck-through old price and quiet lines. */
    muted: string;
    /** The discount badge. */
    badge: string;
    /** The border and fill of a form field. */
    inputBorder: string;
    inputBg: string;
  };
  fonts: {
    /** The face the page is set in. Arabic, because the page is Arabic. */
    body: string;
    /** The face for the headline, when it should shout differently from the body. */
    heading: string;
    /** The store's setting says one face and the live storefront renders another; the live one wins. */
    note: string;
  };
  /** Governorate → price in the store's currency, as the store lists them. */
  shipping: Record<string, number>;
  /** What the store charges when it does not know the governorate. */
  defaultShipping: number;
  /** How the buyer pays. Cash on delivery is the store's own promise, not a decoration. */
  payment: { cashOnDelivery: boolean; online: boolean };
  /** The windows the store states. A null here means the store does not state it. */
  policies: { returnDays: number | null; warranty: string | null; deliveryDays: number | null; shipping: string | null; returns: string | null; cod: string | null };
  whatsapp: string | null;
  email: string | null;
  instagram: string | null;
  /** The store's own measurement ids. Empty means no script is loaded at all. */
  pixel: { meta: string | null; tiktok: string | null; ga4: string | null; gtm: string | null };
  /** Things the store states that do not agree with each other. Shown, never silently resolved. */
  conflicts: string[];
};

export const STORE_PRESET: StorePreset = {
  source: "easyorders",
  readAt: "2026-12-26",
  sources: {
    colors: "easyorders",
    fonts: "easyorders",
    shipping: "easyorders",
    payment: "easyorders",
    policies: "easyorders",
    contact: "easyorders",
    pixel: "easyorders",
    // The store states no warranty in its settings, and the product page must not claim one either. Where a
    // page did carry a warranty line, the merchant confirmed it: that is the shop's own claim, so it is
    // marked as the product page's word — never as a setting, and never as something we made up.
    warranty: "product_page",
  },
  storeName: "XTStores",
  logoUrl: null,
  currency: "ج.م",
  colors: {
    accent: "#00163A",
    page: "#FFFFFF",
    panel: "#FBFCFE",
    ink: "#111111",
    muted: "#6B6B6B",
    badge: "#F54E05",
    inputBorder: "#C9CED6",
    inputBg: "#FBFCFE",
  },
  fonts: {
    // The store's setting names El Messiri, but the live storefront renders IBM Plex Sans Arabic
    // first with Tajawal behind it. The landing follows what the store actually shows.
    body: "plex",
    heading: "plex",
    note: "الإعداد بيقول El Messiri، والستور الحي بيرندر IBM Plex Sans Arabic — اتبعنا الحي.",
  },
  shipping: {
    "السويس": 60, "الدقهلية": 60, "القاهرة": 55, "الفيوم": 65, "العين السخنه": 95,
    "البحر الاحمر": 115, "الأقصر": 65, "الوادي الجديد": 155, "الجيزة": 55, "كفر الشيخ": 60,
    "الإسماعيلية": 60, "المنيا": 65, "أسوان": 65, "مرسي مطروح": 70, "الغردقه": 125,
    "شرم الشيخ": 105, "بور سعيد": 60, "الساحل": 95, "الاسكندرية": 60, "أسيوط": 65,
    "القليوبية": 60, "جنوب سيناء": 115, "دمياط": 60, "الغربية": 60, "قنا": 65,
    "البحيرة": 60, "سوهاج": 65, "المنوفية": 60, "الشرقية": 60, "بني سويف": 65,
  },
  defaultShipping: 90,
  payment: { cashOnDelivery: true, online: false },
  policies: {
    returnDays: 14,
    warranty: null,
    deliveryDays: null,
    shipping: "الشحن مجاني لكل محافظات مصر.",
    returns: "تقدر تستبدل أو ترجّع المنتج — كلّمنا برقم الأوردر وإحنا بنرتّبها.",
    cod: "الدفع عند الاستلام متاح لكل المحافظات.",
  },
  whatsapp: "01061299836",
  email: "Goodhousedowntown@gmail.com",
  instagram: "@xt.stores",
  pixel: { meta: "1986997308461148", tiktok: "CTU6BVJC77U1L1DRAPG", ga4: null, gtm: "GTM-5QXTD2T" },
  conflicts: [
    "الستور بيقول «الشحن مجاني لكل محافظات مصر» وفي نفس الوقت عنده جدول أسعار لكل محافظة (55–155) وافتراضي 90. الاتنين متسجلين هنا، ومحدش بيتصالح لوحده.",
    "بار الإعلان في الستور بيقول «شحن مجاني + خصم 50%»، والخصم مش في أي إعداد. مش بيتنقل للاندينج.",
    "الضمان مش مذكور في إعدادات الستور خالص — سايب فاضي.",
  ],
};

/** The three values offered next to a control: the current one, a step up and a step down. */
export function suggestionsFor(current: number, step: number, min: number, max: number): number[] {
  const clamp = (value: number) => Math.max(min, Math.min(max, Math.round(value)));
  const down = clamp(current - step);
  const up = clamp(current + step);
  return Array.from(new Set([current, down, up])).sort((a, b) => a - b);
}
