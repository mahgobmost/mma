// The pages worth crawling: the marketing root and every shop, with its product pages.
//
// A shop that has no readable address is not in the sitemap, and a product the merchant switched off
// is not either — a sitemap that lists a 404 teaches Google the site is broken.
//
// The query is the shape the live store page uses (`select("id,workspace_id,body").eq("body->>slug")`)
// and the reading happens in this file: an alias on a json path plus `.not()` on the same path looked
// reasonable and returned nothing, and the error was swallowed — the sitemap answered with the root
// alone for every shop, and nothing said so.
import type { MetadataRoute } from "next";
import { publicReader } from "@/lib/landing/public-reader";

export const revalidate = 3600;

type PageRow = {
  id: string;
  workspace_id: string;
  updated_at: string | null;
  body: { slug?: string; html?: string } | null;
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://mma.mahgobmost.workers.dev").replace(/\/$/, "");
  const entries: MetadataRoute.Sitemap = [{ url: `${base}/`, changeFrequency: "weekly", priority: 1 }];

  const read = await publicReader()
    .from("landing_pages")
    .select("id,workspace_id,updated_at,body")
    .order("created_at", { ascending: true })
    .limit(500);
  if (read.error) {
    // Named, not swallowed: a sitemap with one link is a bug report, and the reason has to be in it.
    console.error("sitemap: landing_pages read failed:", read.error.message);
    return entries;
  }

  // One address per slug. The oldest row wins the workspace, the newest row wins the address, so a
  // shop republished three times is one entry, not three.
  const bySlug = new Map<string, PageRow>();
  for (const row of (read.data ?? []) as PageRow[]) {
    const slug = (row.body?.slug ?? "").trim();
    if (!slug) continue;
    const seen = bySlug.get(slug);
    if (!seen || String(row.updated_at ?? "") >= String(seen.updated_at ?? "")) bySlug.set(slug, row);
  }

  for (const [slug, row] of bySlug) {
    entries.push({ url: `${base}/s/${slug}`, lastModified: row.updated_at ?? undefined, changeFrequency: "daily", priority: 0.9 });
    // The published page has its own finished HTML at /l/<slug>. A row without html is a draft, and a
    // draft link answers 404 — it stays out until it is published.
    if ((row.body?.html ?? "") !== "") {
      entries.push({ url: `${base}/l/${slug}`, lastModified: row.updated_at ?? undefined, changeFrequency: "daily", priority: 0.8 });
    }
    const products = await publicReader()
      .from("store_products")
      .select("id,created_at")
      .eq("workspace_id", row.workspace_id)
      .eq("active", true)
      .limit(500);
    if (products.error) {
      console.error(`sitemap: products read failed for ${slug}:`, products.error.message);
      continue;
    }
    for (const product of (products.data ?? []) as Array<{ id: string; created_at: string | null }>) {
      entries.push({ url: `${base}/s/${slug}/p/${product.id}`, lastModified: product.created_at ?? undefined, changeFrequency: "weekly", priority: 0.7 });
    }
  }
  return entries;
}
