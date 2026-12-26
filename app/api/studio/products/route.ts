// The products a merchant can pick for the upsell block, read for her own workspace.
//
// Two rules decide how this reads:
//   * the workspace comes from the session on the server, never from the query string — otherwise the
//     route would be a way to list another merchant's catalogue;
//   * the read goes through the server-side reader, because the panel is a browser page and the
//     catalogue's policy is "the workspace's members read", not "anyone holding the key reads".
import { NextResponse } from "next/server";
import { isConfigured } from "../../../../lib/config";
import { publicReader } from "../../../../lib/landing/public-reader";
import { productFromRow, type StoreProduct, type StoreProductRow } from "../../../../lib/landing/store-products";
import { cookies } from "next/headers";
import { WORKSPACE_COOKIE, listWorkspaces, pickActive } from "../../../../lib/workspaces/active";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "not_configured", products: [] }, { status: 500 });
  const sb = publicReader();
  // The workspace is the one the person picked in the studio, carried in the cookie the studio sets —
  // the same choice every screen makes. Reading "the oldest workspace" here answered a different
  // question from the one the panel was showing, so the picker listed a catalogue nobody was editing.
  const { rows, error: wsError } = await listWorkspaces(sb as unknown as Parameters<typeof listWorkspaces>[0]);
  const chosen = (await cookies()).get(WORKSPACE_COOKIE)?.value ?? null;
  const workspaceId = pickActive(rows, chosen);
  if (wsError || !workspaceId) {
    return NextResponse.json({ ok: false, code: "no_workspace", products: [], workspaceId: null, message: wsError ?? "" }, { status: 400 });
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
    workspaceId,
    products,
    active: products.filter((product) => product.active).length,
    hidden: products.filter((product) => !product.active).length,
  });
}
