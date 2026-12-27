// The pages the studio can open, for the picker in its top bar.
//
// The list belongs to the workspace the open page lives in: that is the store the editor is showing,
// and listing the cookie's workspace instead is how a picker ends up beside a page it cannot name.
// The cookie is the fallback for "no page open yet", exactly as the product picker treats it.
//
// Nothing here decides what a page is called — `lib/landing/pages-list` owns that rule, and it reads
// the same `facts` the renderer reads, so the name in the picker and the name on the page agree.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { publicReader } from "../../../../lib/landing/public-reader";
import { pageOptions, type PageRow } from "../../../../lib/landing/pages-list";
import { cookies } from "next/headers";
import { WORKSPACE_COOKIE, listWorkspaces, pickActive } from "../../../../lib/workspaces/active";

export const dynamic = "force-dynamic";

/**
 * The session, or a 401. The picker lists a merchant's pages, so it answers only a caller who has a
 * session: this route reads with the server's own key, and a service-key read with no session check
 * is a list of every page on the deployment for anyone who asks for it.
 */
async function sessionOf(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const who = await sb.auth.getUser();
  return who.error || !who.data.user ? null : who.data.user.id;
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "not_configured", pages: [] }, { status: 500 });
  if (!(await sessionOf(request))) {
    return NextResponse.json({ ok: false, code: "not_authenticated", pages: [] }, { status: 401 });
  }
  const sb = publicReader();
  const currentId = (new URL(request.url).searchParams.get("landing") ?? "").trim();

  let workspaceId: string | null = null;
  let source = "none";
  if (currentId) {
    const page = await sb.from("landing_pages").select("workspace_id").eq("id", currentId).maybeSingle();
    workspaceId = (page.data as { workspace_id?: string | null } | null)?.workspace_id ?? null;
    if (workspaceId) source = "page";
  }
  if (!workspaceId) {
    const { rows, error } = await listWorkspaces(sb as unknown as Parameters<typeof listWorkspaces>[0]);
    const chosen = (await cookies()).get(WORKSPACE_COOKIE)?.value ?? null;
    workspaceId = error ? null : pickActive(rows, chosen);
    source = workspaceId ? "cookie" : "none";
  }
  if (!workspaceId) {
    return NextResponse.json({ ok: false, code: "no_workspace", pages: [], workspaceId: null, source }, { status: 400 });
  }

  // Ids first, then the window's rows. A page body is the whole landing; thirty-six of them came back
  // as 1.79 MB once and the free Worker answered 503 before doing any work. The picker needs the
  // recent pages, not the archive, so it asks for twenty ids and reads only those bodies.
  const ids = await sb
    .from("landing_pages")
    .select("id")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (ids.error) return NextResponse.json({ ok: false, code: "read_failed", pages: [] }, { status: 500 });
  const idList = ((ids.data ?? []) as Array<{ id: string }>).map((row) => row.id);

  let rows: PageRow[] = [];
  if (idList.length) {
    const read = await sb.from("landing_pages").select("id,headline,body").in("id", idList);
    if (read.error) return NextResponse.json({ ok: false, code: "read_failed", pages: [] }, { status: 500 });
    // `.in` promises no order: the rows go back in the order the ids came in, newest first.
    const byId = new Map(((read.data ?? []) as PageRow[]).map((row) => [row.id, row]));
    rows = idList.map((id) => byId.get(id)).filter((row): row is PageRow => Boolean(row));
  }

  return NextResponse.json({
    ok: true,
    workspaceId,
    source,
    landingId: currentId || null,
    pages: pageOptions(rows, currentId),
  });
}
