// The products a merchant can pick for the upsell block, read for her own workspace.
//
// Two rules decide how this reads:
//   * the workspace comes from the session on the server, never from the query string — otherwise the
//     route would be a way to list another merchant's catalogue;
//   * the read goes through the server-side reader, because the panel is a browser page and the
//     catalogue's policy is "the workspace's members read", not "anyone holding the key reads".
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { publicReader } from "../../../../lib/landing/public-reader";
import { pickerWorkspace, productFromRow, type StoreProduct, type StoreProductRow } from "../../../../lib/landing/store-products";
import { pageCurrency } from "../../../../lib/landing/pages-list";
import { cookies } from "next/headers";
import { WORKSPACE_COOKIE, listWorkspaces, pickActive } from "../../../../lib/workspaces/active";

export const dynamic = "force-dynamic";

/**
 * The session, or nothing. The catalogue belongs to a merchant's store, and this route reads it with
 * the server's key, so the session is the gate: without one it answered anyone with whatever
 * workspace it picked, which is the whole catalogue the day the store has products.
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
  if (!isConfigured) return NextResponse.json({ ok: false, code: "not_configured", products: [] }, { status: 500 });
  if (!(await sessionOf(request))) {
    return NextResponse.json({ ok: false, code: "not_authenticated", products: [] }, { status: 401 });
  }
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
    const chosen = (await cookies()).get(WORKSPACE_COOKIE)?.value ?? null;
    wsError = error;
    cookieWorkspace = error ? null : pickActive(rows, chosen);
  }
  const picked = pickerWorkspace(pageWorkspace, cookieWorkspace);
  const workspaceId = picked.workspaceId;
  if (!workspaceId) {
    return NextResponse.json({ ok: false, code: "no_workspace", products: [], workspaceId: null, source: picked.source, message: wsError ?? "" }, { status: 400 });
  }

  const read = await sb
    .from("store_products")
    .select("external_id,name,price,sale_price,displayed_price,currency,image_url,product_url,active")
    .eq("workspace_id", workspaceId)
    .order("active", { ascending: false })
    .order("name", { ascending: true });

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
