// Reads the ad pixels the merchant saved for this store. Lives beside the storefront pages because
// they are the only place allowed to reach the service-key reader.
import { publicReader } from "../../lib/landing/public-reader";
import { cleanPixels, type Pixels } from "../../lib/store/pixels";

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
