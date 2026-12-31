// The pages the studio can open, for the picker in its top bar.
//
// The list belongs to the workspace the open page lives in: that is the store the editor is showing,
// and listing the cookie's workspace instead is how a picker ends up beside a page it cannot name.
// The cookie is the fallback for "no page open yet", exactly as the product picker treats it.
//
// Nothing here decides what a page is called — `lib/landing/pages-list` owns that rule, and it reads
// the same `facts` the renderer reads, so the name in the picker and the name on the page agree.
import { NextResponse } from "next/server";
import { isConfigured } from "../../../../lib/config";
import { callerOf, forbiddenWorkspace, ownsWorkspace } from "../../../../lib/api/workspace-guard";
import { publicReader } from "../../../../lib/landing/public-reader";
import { pageOptions, type PageRow } from "../../../../lib/landing/pages-list";
import { cookies } from "next/headers";
import { WORKSPACE_COOKIE, listWorkspaces, pickActive } from "../../../../lib/workspaces/active";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "not_configured", pages: [] }, { status: 500 });
  const who = await callerOf(request);
  if (!who.ok) {
    return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول.", pages: [] }, { status: 401 });
  }
  const caller = who.caller;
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
    // The fallback is the caller's own workspace, so a pick that is not theirs cannot become the
    // answer and then fail the check below as if the account had no workspace at all.
    const mine = (rows ?? []).filter((row) => ownsWorkspace(caller, row.id));
    const chosen = (await cookies()).get(WORKSPACE_COOKIE)?.value ?? null;
    workspaceId = error ? null : pickActive(mine, chosen);
    source = workspaceId ? "cookie" : "none";
  }
  if (!workspaceId) {
    return NextResponse.json({ ok: false, code: "no_workspace", pages: [], workspaceId: null, source }, { status: 400 });
  }
  // The page, the cookie and the fallback all name a workspace the request supplied or the server
  // guessed; only the caller's own memberships decide whether it may be read.
  if (!ownsWorkspace(caller, workspaceId)) return forbiddenWorkspace();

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
