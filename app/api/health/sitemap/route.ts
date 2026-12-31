// What the sitemap sees, as numbers.
//
// «locs=1» on the live sitemap says nothing about why: an empty table, a read that failed, and a
// deployment that never landed all look the same from outside. This answers the three separately so
// the next report is a fact instead of a guess.
import { NextResponse } from "next/server";
import { publicReader, hasServiceKey } from "@/lib/landing/public-reader";

export const dynamic = "force-dynamic";

export async function GET() {
  const sb = publicReader();
  let read = await sb.from("landing_pages").select("id,workspace_id,created_at,slug,body").order("created_at", { ascending: true }).limit(500);
  let columnError: string | null = read.error?.message ?? null;
  if (read.error) {
    read = await sb.from("landing_pages").select("id,workspace_id,created_at,body").order("created_at", { ascending: true }).limit(500);
  }
  const rows = (read.data ?? []) as Array<{ id: string; workspace_id: string; created_at: string | null; slug?: string | null; body: { slug?: string; html?: string } | null }>;
  const withSlug = rows.filter((row) => String(row.slug ?? row.body?.slug ?? "").trim() !== "");
  const published = rows.filter((row) => String(row.body?.html ?? "").trim() !== "");
  return NextResponse.json({
    ok: !read.error,
    service_key: hasServiceKey(),
    rows: rows.length,
    with_slug: withSlug.length,
    published: published.length,
    workspaces: [...new Set(rows.map((row) => row.workspace_id))].length,
    slugs: withSlug.slice(0, 20).map((row) => ({ slug: String(row.slug ?? row.body?.slug ?? "").trim(), published: String(row.body?.html ?? "").trim() !== "" })),
    column_error: columnError,
    error: read.error?.message ?? null,
  });
}
