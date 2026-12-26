// The store's own settings, in one object.
//
// The merchant asked for his real EasyOrders settings to be applied to the landing editor: colours,
// fonts, logo, shipping by governorate, payment, currency, policies, WhatsApp and the pixel. The
// inventory of his real store is being read now, so this file holds a placeholder preset with the
// values we can defend today, and every value that is a guess is marked as one.
//
// Replace the VALUES here and nothing else: the palette, the three suggestions and the default font
// all read this object, so the real store lands without touching the editor, the schema or the
// renderer.

export type StorePreset = {
  /** Where the values came from. «temporary» means the real store has not been read yet. */
  source: "temporary" | "easyorders" | "merchant";
  readAt: string | null;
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
  };
  fonts: {
    /** The face the page is set in. Arabic, because the page is Arabic. */
    body: string;
    /** The face for the headline, when it should shout differently from the body. */
    heading: string;
  };
  /** Governorate → price in the store's currency. A governorate missing here is free. */
  shipping: Record<string, number>;
  /** How the buyer pays. Cash on delivery is the store's own promise, not a decoration. */
  payment: { cashOnDelivery: boolean; online: boolean };
  /** The windows the store states, in days. */
  policies: { returnDays: number | null; warranty: string | null; deliveryDays: string | null };
  whatsapp: string | null;
  /** The store's own measurement ids. Empty means no script is loaded at all. */
  pixel: { meta: string | null; tiktok: string | null; ga4: string | null };
};

// TEMPORARY: colours and type come from the store's published identity as the merchant has been
// writing it in this project. Shipping prices, policies, WhatsApp and pixels are NOT read from the
// store yet and stay empty rather than guessed: an empty value means «not known», never «zero».
export const STORE_PRESET: StorePreset = {
  source: "temporary",
  readAt: null,
  storeName: "XTStores",
  logoUrl: null,
  currency: "ج.م",
  colors: {
    accent: "#00163A",
    page: "#ffffff",
    panel: "#f4f6fa",
    ink: "#0b1220",
    muted: "#5a6472",
    badge: "#0b7a3b",
  },
  fonts: {
    body: "cairo",
    heading: "cairo",
  },
  shipping: {},
  payment: { cashOnDelivery: true, online: false },
  policies: { returnDays: 14, warranty: null, deliveryDays: null },
  whatsapp: null,
  pixel: { meta: null, tiktok: null, ga4: null },
};

/** The three values offered next to a control: the current one, a step up and a step down. */
export function suggestionsFor(current: number, step: number, min: number, max: number): number[] {
  const clamp = (value: number) => Math.max(min, Math.min(max, Math.round(value)));
  const down = clamp(current - step);
  const up = clamp(current + step);
  return Array.from(new Set([current, down, up])).sort((a, b) => a - b);
}
