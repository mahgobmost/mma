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
  // Ids first, then the rows for those ids — the shape this repo uses everywhere a whole table is
  // touched. One answer with every page's body is what killed the republish route on the free Worker,
  // and a diagnostic endpoint is not the place to repeat it.
  const ids = await sb.from("landing_pages").select("id").order("created_at", { ascending: true }).limit(500);
  if (ids.error) {
    return NextResponse.json({ ok: false, service_key: hasServiceKey(), rows: 0, error: ids.error.message }, { status: 500 });
  }
  const pageIds = ((ids.data ?? []) as Array<{ id: string }>).map((row) => row.id);

  // One read, one fallback, no loop: a database without 0133 has no `slug` column, and asking for it
  // is the only thing that can fail here. Two explicit attempts say which one answered, and neither
  // walks a catalogue — this endpoint reports, it does not process.
  const wide = pageIds.length
    ? await sb.from("landing_pages").select("id,workspace_id,created_at,slug,body").in("id", pageIds).limit(500)
    : { data: [], error: null };
  const narrow = wide.error && pageIds.length
    ? await sb.from("landing_pages").select("id,workspace_id,created_at,body").in("id", pageIds).limit(500)
    : null;
  const rows = ((narrow ? narrow.data : wide.data) ?? []) as unknown as PageRow[];
  const columnError: string | null = wide.error ? wide.error.message : null;
  const readError: string | null = narrow ? (narrow.error?.message ?? null) : (wide.error?.message ?? null);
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
