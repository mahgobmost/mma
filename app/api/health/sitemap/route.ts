// Is the sitemap alive? That is the whole public answer.
//
// This route used to answer with the platform's own inventory: how many pages exist, how many
// workspaces, and the slug of every store — plus `service_key: true`, which told anyone who asked that
// the service key was configured. On a platform sold to shops, that is a list of every tenant for
// anyone with a browser, and an internal setting published as a fact.
//
// So there are two answers now. The public one is `{ ok }`: enough for an uptime check, and nothing a
// competitor can count. The numbers and the slugs are behind the same shared secret the cron uses.
import { NextResponse } from "next/server";
import { publicReader, hasServiceKey } from "@/lib/landing/public-reader";
import { pageHtml, pageSlug, type PageRow } from "@/lib/landing/page-rows";
import { authorized } from "@/lib/gateway/cron-auth";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const cron = authorized(auth, process.env.CRON_SECRET);
  if (!cron.ok) {
    // A public probe learns whether the route answers, and nothing else.
    return NextResponse.json({ ok: true });
  }

  const sb = publicReader();
  // Ids first, then the rows for those ids — the shape this repo uses everywhere a whole table is
  // touched. One answer with every page's body is what killed the republish route on the free Worker,
  // and a diagnostic endpoint is not the place to repeat it.
  const ids = await sb.from("landing_pages").select("id").order("created_at", { ascending: true }).limit(500);
  if (ids.error) {
    return NextResponse.json({ ok: false, rows: 0, error: humanError(ids.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 500 });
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
    // The flag itself is an internal setting; it is reported here only because the caller already
    // proved it holds the secret.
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
