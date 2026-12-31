// Reads the ad pixels the merchant saved for this store. Lives beside the storefront pages because
// they are the only place allowed to reach the service-key reader.
import { publicReader } from "../../lib/landing/public-reader";
import { cleanPixels, type Pixels } from "../../lib/store/pixels";
import { isValidCurrency, readStoreOptions, type StoreOptions } from "../../lib/store/store-options";

export async function storePixels(slug: string): Promise<Pixels> {
  const page = await publicReader()
    .from("landing_pages")
    .select("body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const raw = (page.data as { body?: { options?: { pixels?: Pixels } } } | null)?.body?.options?.pixels ?? null;
  return cleanPixels(raw);
}

/** The pixels and the currency the merchant saved, for the storefront. */
export async function storeOptions(slug: string): Promise<StoreOptions> {
  const page = await publicReader()
    .from("landing_pages")
    .select("body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return readStoreOptions((page.data as { body?: { options?: unknown } } | null)?.body?.options);
}

/** The currency only when the merchant actually saved one: null means «use the product's». */
export async function storeCurrency(slug: string): Promise<string | null> {
  const page = await publicReader()
    .from("landing_pages")
    .select("body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const options = (page.data as { body?: { options?: { currency?: unknown } } } | null)?.body?.options;
  return typeof options?.currency === "string" && isValidCurrency(options.currency) ? options.currency.trim().toUpperCase() : null;
}
