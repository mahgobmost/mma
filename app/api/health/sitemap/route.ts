// What the sitemap sees, as numbers.
//
// «locs=1» on the live sitemap says nothing about why: an empty table, a read that failed, and a
// deployment that never landed all look the same from outside. This answers the three separately so
// the next report is a fact instead of a guess.
import { NextResponse } from "next/server";
import { publicReader, hasServiceKey } from "@/lib/landing/public-reader";
import { pageHtml, pageSlug, type PageRow } from "@/lib/landing/page-rows";

export const dynamic = "force-dynamic";

export async function GET() {
  const sb = publicReader();
  let read = await sb.from("landing_pages").select("id,workspace_id,created_at,slug,body").order("created_at", { ascending: true }).limit(500);
  let columnError: string | null = read.error?.message ?? null;
  if (read.error) {
    read = await sb.from("landing_pages").select("id,workspace_id,created_at,body").order("created_at", { ascending: true }).limit(500);
  }
  const rows = (read.data ?? []) as unknown as PageRow[];
  const withSlug = rows.filter((row) => pageSlug(row) !== "");
  const published = rows.filter((row) => pageHtml(row) !== "");
  return NextResponse.json({
    ok: !read.error,
    service_key: hasServiceKey(),
    rows: rows.length,
    with_slug: withSlug.length,
    published: published.length,
    workspaces: [...new Set(rows.map((row) => row.workspace_id))].length,
    slugs: withSlug.slice(0, 20).map((row) => ({ slug: pageSlug(row), published: pageHtml(row) !== "" })),
    column_error: columnError,
    error: read.error?.message ?? null,
  });
}
