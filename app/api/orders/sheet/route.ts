// The orders list as a file the merchant opens in Google Sheets.
//
// The rows are read with the caller's own token, so RLS decides what is in the file — the same rows
// the orders screen shows, not every merchant's orders. The answer is text/tab-separated-values with
// a file name, because Sheets splits a pasted tab into cells and a downloaded file opens straight in.
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { ordersToTsv, sheetFileName, type SheetOrder } from "../../../../lib/orders/sheet";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

function clientFor(token: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  const sb = clientFor(token);

  // The file carries the list the merchant is looking at, not every order ever: the screen's tab,
  // search and filters ride along as query parameters and go through the same `orders_page` read, so
  // a sheet made from a filtered list has the filtered rows in it.
  const params = new URL(request.url).searchParams;
  // A window, because the sheet is a working file: 500 rows is a month of a busy COD store, and a
  // read with no bound is the read this app has been burned by before.
  const limit = 500;
  const rows = await sb.rpc("orders_page", {
    p_tab: params.get("tab") || "all",
    p_search: params.get("search") ?? "",
    p_limit: limit,
    p_offset: 0,
    p_sort: "desc",
    p_status: params.get("status") || null,
    p_payment: params.get("payment") || null,
    p_from: params.get("from") || null,
    p_to: params.get("to") || null,
  });
  if (rows.error) return fail(400, "orders_read_failed", humanError(rows.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  const body = (rows.data ?? {}) as { rows?: SheetOrder[] };
  const orders = body.rows ?? [];
  if (!orders.length) return fail(404, "no_orders", "مفيش أوردرات تتصدّر لسه.");

  const tsv = ordersToTsv(orders);
  return new Response(tsv, {
    headers: {
      "content-type": "text/tab-separated-values; charset=utf-8",
      "content-disposition": `attachment; filename="${sheetFileName()}"`,
      "cache-control": "no-store",
      "x-orders-in-file": String(orders.length),
    },
  });
}
