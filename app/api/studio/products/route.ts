// The products a merchant can pick for the upsell block, read for her own workspace.
//
// Two rules decide how this reads:
//   * the workspace comes from the session on the server, never from the query string — otherwise the
//     route would be a way to list another merchant's catalogue;
//   * the read goes through the server-side reader, because the panel is a browser page and the
//     catalogue's policy is "the workspace's members read", not "anyone holding the key reads".
import { NextResponse } from "next/server";
import { liveRows } from "@/lib/api/live-rows";
import { isConfigured } from "../../../../lib/config";
import { callerOf, forbiddenWorkspace, ownsWorkspace } from "../../../../lib/api/workspace-guard";
import { publicReader } from "../../../../lib/landing/public-reader";
import { pickerWorkspace, productFromRow, type StoreProduct, type StoreProductRow } from "../../../../lib/landing/store-products";
import { pageCurrency } from "../../../../lib/landing/pages-list";
import { cookies } from "next/headers";
import { WORKSPACE_COOKIE, listWorkspaces, pickActive } from "../../../../lib/workspaces/active";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "not_configured", products: [] }, { status: 500 });
  const who = await callerOf(request);
  if (!who.ok) {
    return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول.", products: [] }, { status: 401 });
  }
  const caller = who.caller;
  const sb = publicReader();

  // The picker opens inside a page, so the page decides which store is read — the same workspace the
  // preview resolves the product in. Two different answers here is an empty picker beside a page that
  // clearly carries a product. The studio's cookie is the fallback for "no page open yet", not the
  // rule: it is a browser choice, and the page is a fact.
  const landingId = (new URL(request.url).searchParams.get("landing") ?? "").trim();
  let pageWorkspace: string | null = null;
  // The currency is read off the same page row: the picker must print what the page prints, and the
  // page's `facts.currency` is the only place that number is decided.
  let currency: string | null = null;
  if (landingId) {
    const page = await sb.from("landing_pages").select("workspace_id,body").eq("id", landingId).maybeSingle();
    const row = page.data as { workspace_id?: string | null; body?: unknown } | null;
    pageWorkspace = row?.workspace_id ?? null;
    currency = pageCurrency(row?.body);
  }
  let cookieWorkspace: string | null = null;
  let wsError: string | null = null;
  if (!pageWorkspace) {
    const { rows, error } = await listWorkspaces(sb as unknown as Parameters<typeof listWorkspaces>[0]);
    // Same rule as the page picker: the fallback comes from the caller's own workspaces, so the
    // cookie can never point the read at a store that is not theirs.
    const mine = (rows ?? []).filter((row) => ownsWorkspace(caller, row.id));
    const chosen = (await cookies()).get(WORKSPACE_COOKIE)?.value ?? null;
    wsError = error;
    cookieWorkspace = error ? null : pickActive(mine, chosen);
  }
  const picked = pickerWorkspace(pageWorkspace, cookieWorkspace);
  const workspaceId = picked.workspaceId;
  if (!workspaceId) {
    return NextResponse.json({ ok: false, code: "no_workspace", products: [], workspaceId: null, source: picked.source, message: wsError ?? "" }, { status: 400 });
  }
  // The page id in the query string and the studio's cookie both come from the caller: the catalogue
  // is read with the server's key, so membership is the only thing that says this store is theirs.
  if (!ownsWorkspace(caller, workspaceId)) return forbiddenWorkspace();

  const read = await liveRows(
    () =>
      sb
        .from("store_products")
        .select("external_id,name,price,sale_price,displayed_price,currency,image_url,product_url,active")
        .eq("workspace_id", workspaceId)
        .is("deleted_at", null)
        .order("active", { ascending: false })
        .order("name", { ascending: true }),
    () =>
      sb
        .from("store_products")
        .select("external_id,name,price,sale_price,displayed_price,currency,image_url,product_url,active")
        .eq("workspace_id", workspaceId)
        .order("active", { ascending: false })
        .order("name", { ascending: true }),
  );

  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", products: [] }, { status: 500 });

  // A row the store gave no id for cannot be picked, so it is not offered: the page stores the store's
  // own id, and a product without one could never be matched again on a re-read.
  const products = ((read.data ?? []) as StoreProductRow[])
    .map((row) => productFromRow(row))
    .filter((product): product is StoreProduct => Boolean(product));

  return NextResponse.json({
    ok: true,
    // Which workspace answered and why that one: a list from the wrong store reads as "no products".
    workspaceId,
    source: picked.source,
    landingId: landingId || null,
    currency,
    products,
    active: products.filter((product) => product.active).length,
    hidden: products.filter((product) => !product.active).length,
  });
}
