// The pages worth crawling: the marketing root and every published shop, with its product pages.
//
// A shop that is not published is not in the sitemap, and a product the merchant switched off is not
// either — a sitemap that lists a 404 teaches Google the site is broken.
import type { MetadataRoute } from "next";
import { publicReader } from "@/lib/landing/public-reader";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://mma.mahgobmost.workers.dev").replace(/\/$/, "");
  const entries: MetadataRoute.Sitemap = [{ url: `${base}/`, changeFrequency: "weekly", priority: 1 }];
  try {
    const pages = await publicReader()
      .from("landing_pages")
      .select("workspace_id,slug:body->>slug,updated_at")
      .not("body->>slug", "is", null)
      .limit(500);
    const stores = ((pages.data ?? []) as Array<{ workspace_id: string; slug: string; updated_at: string | null }>).filter((row) => row.slug);
    for (const store of stores) {
      entries.push({ url: `${base}/s/${store.slug}`, lastModified: store.updated_at ?? undefined, changeFrequency: "daily", priority: 0.9 });
      const products = await publicReader()
        .from("store_products")
        .select("id,created_at")
        .eq("workspace_id", store.workspace_id)
        .eq("active", true)
        .limit(500);
      for (const product of (products.data ?? []) as Array<{ id: string; created_at: string | null }>) {
        entries.push({ url: `${base}/s/${store.slug}/p/${product.id}`, lastModified: product.created_at ?? undefined, changeFrequency: "weekly", priority: 0.7 });
      }
    }
  } catch {
    // A sitemap that cannot read the database still answers with the root rather than a 500.
  }
  return entries;
}
