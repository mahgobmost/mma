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
import { liveRows } from "@/lib/api/live-rows";
import { publicReader } from "@/lib/landing/public-reader";
import { pageHtml, pageSlug, type PageRow } from "@/lib/landing/page-rows";

// A build must never need a runtime secret.
//
// `publicReader()` refuses without `SUPABASE_SERVICE_KEY` — the right rule at runtime, and a build-killer
// at build time: the key is a Worker secret, the build environment does not have it, Next prerendered this
// route because of `revalidate`, the throw failed the build, and the live Worker kept serving the last
// version it had managed to publish. Fourteen commits sat on main while the site was hours old.
//
// So the route renders per request (where the secret exists), and a missing key answers with the root
// entry and a line in the log instead of taking the build down with it.
export const dynamic = "force-dynamic";

const COLUMNS = ["id,workspace_id,created_at,slug,body", "id,workspace_id,created_at,body"];

/** The pages, with the slug column when the database has it and without it when it does not. */
async function readPages(): Promise<{ rows: PageRow[]; error: string | null }> {
  let sb;
  try {
    sb = publicReader();
  } catch (caught) {
    return { rows: [], error: caught instanceof Error ? caught.message : "القارئ العام رفض القراية" };
  }
  let lastError = "no read attempted";
  for (const columns of COLUMNS) {
    // المؤرشف مابيتعرضش لمحركات البحث: لينكه بيبقى حر لمتجر تاني.
    const read = await sb.from("landing_pages").select(columns).is("archived_at", null).order("created_at", { ascending: true }).limit(500);
    if (!read.error) return { rows: (read.data ?? []) as unknown as PageRow[], error: null };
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
    const slug = pageSlug(row);
    if (!slug) continue;
    const seen = bySlug.get(slug);
    if (!seen || String(row.created_at ?? "") >= String(seen.created_at ?? "")) bySlug.set(slug, row);
  }

  for (const [slug, row] of bySlug) {
    // A shop that was never published is not a page to index: it is a shop being prepared, and listing
    // it teaches Google to crawl a merchant's unfinished work on the platform's domain.
    if (pageHtml(row) === "") continue;
    entries.push({ url: `${base}/s/${slug}`, lastModified: row.created_at ?? undefined, changeFrequency: "daily", priority: 0.9 });
    // The published landing page has its own finished HTML at /l/<slug>. A row without html is a
    // draft, and a draft link answers 404 — it stays out until it is published.
    if (pageHtml(row) !== "") {
      entries.push({ url: `${base}/l/${slug}`, lastModified: row.created_at ?? undefined, changeFrequency: "daily", priority: 0.8 });
    }
    const products = await liveRows(
      () =>
        publicReader()
          .from("store_products")
          .select("id,created_at")
          .eq("workspace_id", row.workspace_id)
          .eq("active", true)
          .is("deleted_at", null)
          .limit(500),
      () =>
        publicReader()
          .from("store_products")
          .select("id,created_at")
          .eq("workspace_id", row.workspace_id)
          .eq("active", true)
          .limit(500),
    );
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
