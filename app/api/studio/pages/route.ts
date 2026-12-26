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
import { publicReader } from "../../../../lib/landing/public-reader";
import { pageOptions, type PageRow } from "../../../../lib/landing/pages-list";
import { cookies } from "next/headers";
import { WORKSPACE_COOKIE, listWorkspaces, pickActive } from "../../../../lib/workspaces/active";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "not_configured", pages: [] }, { status: 500 });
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

  const read = await sb
    .from("landing_pages")
    .select("id,headline,body")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", pages: [] }, { status: 500 });

  return NextResponse.json({
    ok: true,
    workspaceId,
    source,
    landingId: currentId || null,
    pages: pageOptions((read.data ?? []) as PageRow[], currentId),
  });
}
