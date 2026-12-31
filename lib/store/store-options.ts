// What a store keeps about itself, beside its products: the ad pixels it reports to and the currency it
// sells in.
//
// Both live on the store's own page (`landing_pages.body.options`), because the storefront is what reads
// them: the pixels so `StorePixels` can inject the script, the currency so the Purchase event reports the
// number the customer actually paid. The pixel script used to report `EGP` because that is what was typed
// into the component — a shop selling in riyals taught Meta a pound figure nobody spent.
import { cleanPixels, type Pixels } from "./pixels";

/** The currencies a shop can sell in. The code is what the ad platforms expect; the label is Arabic. */
export const CURRENCIES: { code: string; label: string }[] = [
  { code: "EGP", label: "جنيه مصري" },
  { code: "SAR", label: "ريال سعودي" },
  { code: "AED", label: "درهم إماراتي" },
  { code: "KWD", label: "دينار كويتي" },
  { code: "QAR", label: "ريال قطري" },
  { code: "BHD", label: "دينار بحريني" },
  { code: "OMR", label: "ريال عماني" },
  { code: "JOD", label: "دينار أردني" },
  { code: "MAD", label: "درهم مغربي" },
  { code: "TND", label: "دينار تونسي" },
  { code: "DZD", label: "دينار جزائري" },
  { code: "IQD", label: "دينار عراقي" },
  { code: "LYD", label: "دينار ليبي" },
  { code: "USD", label: "دولار أمريكي" },
  { code: "EUR", label: "يورو" },
];

export const DEFAULT_CURRENCY = "EGP";

export function isValidCurrency(value: string): boolean {
  return CURRENCIES.some((currency) => currency.code === value.trim().toUpperCase());
}

export type StoreOptions = { pixels: Pixels; currency: string };

/** What the storefront acts on. An unknown currency falls back to the pound, never to an empty string. */
export function readStoreOptions(raw: unknown): StoreOptions {
  const options = (raw ?? {}) as { pixels?: Pixels; currency?: unknown };
  const currency = typeof options.currency === "string" && isValidCurrency(options.currency) ? options.currency.trim().toUpperCase() : DEFAULT_CURRENCY;
  return { pixels: cleanPixels(options.pixels), currency };
}

/** The body to write: everything the page already had, with these two fields replaced. */
export function mergeStoreOptions(body: Record<string, unknown> | null, next: StoreOptions): Record<string, unknown> {
  const current = (body ?? {}) as { options?: Record<string, unknown> };
  const options = { ...(current.options ?? {}), pixels: next.pixels, currency: next.currency };
  return { ...current, options };
}

/** A store this account can theme and configure: the newest published page of a shop. */
export type StoreRow = { id: string; slug: string; body?: Record<string, unknown> | null };

export type StorePick =
  | { ok: true; row: StoreRow; auto: boolean }
  | { ok: false; code: "no_store" | "choose_store"; message: string };

/**
 * Which store a settings field is being edited for.
 *
 * The screen used to take the newest published page and write the pixel on it. A workspace with three
 * shops therefore had one pixel and two shops reporting nothing, and the screen never said it was writing
 * to a single row. A pixel is per shop, not per workspace: two shops can advertise from two different ad
 * accounts, and one pixel counting both measures neither. So the choice is explicit when there is a choice,
 * automatic when there is only one shop, and never a guess.
 */
export function pickStore(stores: StoreRow[], chosenId: string | null): StorePick {
  if (stores.length === 0) return { ok: false, code: "no_store", message: "مفيش متجر منشور على المساحة دي لسه." };
  if (stores.length === 1) {
    const only = stores[0] as StoreRow;
    return { ok: true, row: only, auto: true };
  }
  const chosen = chosenId ? stores.find((row) => row.id === chosenId) ?? null : null;
  if (!chosen) {
    return {
      ok: false,
      code: "choose_store",
      message: "اختاري المتجر اللي بتعدّلي إعداده الأول — البيكسل بيتحفظ على متجر واحد، وكل متجر ممكن يكون له حساب إعلانات مختلف.",
    };
  }
  return { ok: true, row: chosen, auto: false };
}
