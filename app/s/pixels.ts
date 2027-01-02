// Reads the ad pixels the merchant saved for this store. Lives beside the storefront pages because
// they are the only place allowed to reach the service-key reader.
import { publicReader } from "../../lib/landing/public-reader";
import { cleanPixels, type Pixels } from "../../lib/store/pixels";
import { isValidCurrency, readStoreOptions, type StoreOptions } from "../../lib/store/store-options";
import { currencyChoices, pickDisplay, VISITOR_CURRENCY_COOKIE, type Money } from "../../lib/store/currency";
import { readSlugPage } from "../../lib/store/live-page";
import { cookies } from "next/headers";

/**
 * The pixels a storefront reports to, read at request time from the store's own page.
 *
 * This is the one pixel path that does not need a republish: `/s/[slug]` reads the row on every request
 * and injects the ids into the page it builds. A landing page is different — its HTML is stored at
 * publish time, so the pixel inside it moves only when the page is republished. Two paths, two rules.
 */
export async function storePixels(slug: string): Promise<Pixels> {
  const page = await readSlugPage<{ body?: { options?: { pixels?: Pixels } } }>(publicReader() as never, slug, "body");
  const raw = page?.body?.options?.pixels ?? null;
  return cleanPixels(raw);
}

/** The pixels and the currency the merchant saved, for the storefront. */
export async function storeOptions(slug: string): Promise<StoreOptions> {
  const page = await readSlugPage<{ body?: { options?: unknown } }>(publicReader() as never, slug, "body");
  return readStoreOptions(page?.body?.options);
}

/** اختيار الزائر من الكوكي، أو `null` لو مفيش اختيار صالح. */
async function visitorCurrency(): Promise<string | null> {
  try {
    const jar = await cookies();
    const raw = jar.get(VISITOR_CURRENCY_COOKIE)?.value ?? "";
    return /^[A-Za-z]{3}$/.test(raw.trim()) ? raw.trim().toUpperCase() : null;
  } catch {
    // بره سياق الطلب (تست، أو بناء) مفيش كوكيز: الصفحة بتترسم بعملة المتجر، وده سلوكها القديم بالحرف.
    return null;
  }
}

/**
 * عملة العرض والاختيارات، من إعدادات المتجر اللي الصفحة قارياها أصلًا.
 *
 * مفيش قراية زيادة للداتا: الصفحة عندها `store.body.options`، واللي بيتقرا هنا هو كوكي الزائر بس.
 * الدالة اللي كانت بتقرا الصف تاني كانت رحلة شبكة زيادة على كل صفحة متجر.
 *
 * الصفحة كانت بتقرا الكود بس (`storeCurrency`) وتبعته للكومبوننتس، فالسعر بالدولار كان رقم الجنيه
 * وعليه علامة $. دلوقتي الصفحة بتقرا الإعداد + اختيار الزائر وتبعت `Money` — والسعر بيتحوّل في
 * `egp()` وقت الكتابة، مش في أي مكان بيتخزّن.
 */
export async function displayFor(options: unknown): Promise<{ money: Money; choices: Money[] }> {
  const parsed = readStoreOptions(options);
  const rates = parsed.currencyRates ?? [];
  const chosen = await visitorCurrency();
  return { money: pickDisplay(chosen, parsed.currency, rates), choices: currencyChoices(parsed.currency, rates) };
}

/** The currency only when the merchant actually saved one: null means «use the product's». */
export async function storeCurrency(slug: string): Promise<string | null> {
  const page = await readSlugPage<{ body?: { options?: { currency?: unknown } } }>(publicReader() as never, slug, "body");
  const options = page?.body?.options;
  return typeof options?.currency === "string" && isValidCurrency(options.currency) ? options.currency.trim().toUpperCase() : null;
}
