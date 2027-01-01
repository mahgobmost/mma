// Reads the ad pixels the merchant saved for this store. Lives beside the storefront pages because
// they are the only place allowed to reach the service-key reader.
import { publicReader } from "../../lib/landing/public-reader";
import { cleanPixels, type Pixels } from "../../lib/store/pixels";
import { isValidCurrency, readStoreOptions, type StoreOptions } from "../../lib/store/store-options";
import { readSlugPage } from "../../lib/store/live-page";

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

/** The currency only when the merchant actually saved one: null means «use the product's». */
export async function storeCurrency(slug: string): Promise<string | null> {
  const page = await readSlugPage<{ body?: { options?: { currency?: unknown } } }>(publicReader() as never, slug, "body");
  const options = page?.body?.options;
  return typeof options?.currency === "string" && isValidCurrency(options.currency) ? options.currency.trim().toUpperCase() : null;
}
