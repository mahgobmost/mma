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
  // Two shapes in a loop, not one variable assigned twice: the fallback read returns rows without
  // `slug`, and a reassignment cannot widen a type the first read already fixed. The sitemap reads
  // the same way, so a database without 0133 is answered, not crashed.
  const COLUMNS = ["id,workspace_id,created_at,slug,body", "id,workspace_id,created_at,body"];
  let rows: PageRow[] = [];
  let columnError: string | null = null;
  let readError: string | null = null;
  for (const columns of COLUMNS) {
    const read = await sb.from("landing_pages").select(columns).order("created_at", { ascending: true }).limit(500);
    if (!read.error) {
      rows = (read.data ?? []) as unknown as PageRow[];
      readError = null;
      break;
    }
    if (columns.includes("slug")) columnError = read.error.message;
    readError = read.error.message;
  }
  const withSlug = rows.filter((row) => pageSlug(row) !== "");
  const published = rows.filter((row) => pageHtml(row) !== "");
  return NextResponse.json({
    ok: readError === null,
    service_key: hasServiceKey(),
    rows: rows.length,
    with_slug: withSlug.length,
    published: published.length,
    workspaces: [...new Set(rows.map((row) => row.workspace_id))].length,
    slugs: withSlug.slice(0, 20).map((row) => ({ slug: pageSlug(row), published: pageHtml(row) !== "" })),
    column_error: columnError,
    error: readError,
  });
}
