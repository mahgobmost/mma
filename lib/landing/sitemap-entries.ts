// The pages worth crawling: the marketing root and every shop, with its product pages.
//
// A shop with no readable address is not in the sitemap, and a product the merchant switched off is
// not either — a sitemap that lists a 404 teaches Google the site is broken.
//
// This file was answering with the root alone for every shop because the select asked for
// `updated_at`, a column `landing_pages` does not have, and the failure was caught and dropped. The
// table has `created_at`; that is what a sitemap's lastModified gets, and any read error is now named
// instead of being turned into a one-link sitemap that looks like a success.
import { liveRows } from "../api/live-rows";
import { publicReader } from "./public-reader";
import { pageHtml, pageSlug, type PageRow } from "./page-rows";

// The entries, not the route.
//
// They lived in `app/sitemap.ts`, which Next prerenders at build time — and `publicReader()` refuses
// without `SUPABASE_SERVICE_KEY`, a Worker secret the build environment does not have. The throw failed
// every build and the live Worker kept serving the last version it had published: fourteen commits sat on
// main while the site was hours old. The route is now a handler (`app/sitemap.xml/route.ts`) that renders
// per request and carries its own cache header, and the entries live here where they are plain data.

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

export type SitemapEntry = { url: string; lastModified?: string; changeFrequency: string; priority: number };

/** كل لينك في خريطة الموقع، بالترتيب اللي بيتكتب في الملف. */
export async function sitemapEntries(): Promise<SitemapEntry[]> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://mma.mahgobmost.workers.dev").replace(/\/$/, "");
  const entries: SitemapEntry[] = [{ url: `${base}/`, changeFrequency: "weekly", priority: 1 }];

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

const escapeXml = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** الملف نفسه كنص. دالة نضيفة، فالاختبار بيسألها من غير قاعدة ولا شبكة. */
export function sitemapXml(entries: SitemapEntry[]): string {
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...entries.map((entry) =>
      [
        `  <url>`,
        `    <loc>${escapeXml(entry.url)}</loc>`,
        entry.lastModified ? `    <lastmod>${escapeXml(entry.lastModified)}</lastmod>` : "",
        `    <changefreq>${entry.changeFrequency}</changefreq>`,
        `    <priority>${entry.priority}</priority>`,
        `  </url>`,
      ]
        .filter(Boolean)
        .join("\n"),
    ),
    `</urlset>`,
    ``,
  ].join("\n");
}
