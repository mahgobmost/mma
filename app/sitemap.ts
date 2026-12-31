// The pages worth crawling: the marketing root and every shop, with its product pages.
//
// A shop with no readable address is not in the sitemap, and a product the merchant switched off is
// not either — a sitemap that lists a 404 teaches Google the site is broken.
//
// This file was answering with the root alone for every shop because the select asked for
// `updated_at`, a column `landing_pages` does not have, and the failure was caught and dropped. The
// table has `created_at`; that is what a sitemap's lastModified gets, and any read error is now named
// instead of being turned into a one-link sitemap that looks like a success.
import type { MetadataRoute } from "next";
import { publicReader } from "@/lib/landing/public-reader";

export const revalidate = 3600;

type PageRow = {
  id: string;
  workspace_id: string;
  created_at: string | null;
  /** The address as a column (0133). Absent until that migration is applied. */
  slug?: string | null;
  body: { slug?: string; html?: string } | null;
};

const COLUMNS = ["id,workspace_id,created_at,slug,body", "id,workspace_id,created_at,body"];

/** The pages, with the slug column when the database has it and without it when it does not. */
async function readPages(): Promise<{ rows: PageRow[]; error: string | null }> {
  const sb = publicReader();
  let lastError = "no read attempted";
  for (const columns of COLUMNS) {
    const read = await sb.from("landing_pages").select(columns).order("created_at", { ascending: true }).limit(500);
    if (!read.error) return { rows: (read.data ?? []) as PageRow[], error: null };
    lastError = read.error.message;
  }
  return { rows: [], error: lastError };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://mma.mahgobmost.workers.dev").replace(/\/$/, "");
  const entries: MetadataRoute.Sitemap = [{ url: `${base}/`, changeFrequency: "weekly", priority: 1 }];

  const { rows, error } = await readPages();
  if (error) {
    // A sitemap with one link is a bug report; the reason belongs in the log with it.
    console.error("sitemap: landing_pages read failed:", error);
    return entries;
  }

  // One entry per address. A shop republished three times is one entry, not three: the newest row
  // owns the address.
  const bySlug = new Map<string, PageRow>();
  for (const row of rows) {
    const slug = String(row.slug ?? row.body?.slug ?? "").trim();
    if (!slug) continue;
    const seen = bySlug.get(slug);
    if (!seen || String(row.created_at ?? "") >= String(seen.created_at ?? "")) bySlug.set(slug, row);
  }

  for (const [slug, row] of bySlug) {
    // The shop is built from the brief when it is opened, so it answers for any address that exists.
    entries.push({ url: `${base}/s/${slug}`, lastModified: row.created_at ?? undefined, changeFrequency: "daily", priority: 0.9 });
    // The published landing page has its own finished HTML at /l/<slug>. A row without html is a
    // draft, and a draft link answers 404 — it stays out until it is published.
    if (String(row.body?.html ?? "").trim() !== "") {
      entries.push({ url: `${base}/l/${slug}`, lastModified: row.created_at ?? undefined, changeFrequency: "daily", priority: 0.8 });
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
