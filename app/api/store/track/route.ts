// Where is my order: one customer, one order number, one phone.
//
// The lookup runs on the server with the service reader because a customer has no session and the
// orders table is closed to the anonymous key — the same reason the thank-you page reads on the server.
// Only the fields a customer needs come back: status, what she ordered, the total and the day. Her
// address and anyone else's order never leave the database.
import { NextResponse } from "next/server";
import { isConfigured } from "../../../../lib/config";
import { publicReader } from "../../../../lib/landing/public-reader";
import { uuidPrefixRange, matchOrder, normalizeOrderNumber, orderStatusLabel, phoneCandidates, type TrackedOrder } from "../../../../lib/store/track";

export const dynamic = "force-dynamic";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail(400, "bad_body", "الطلب مش JSON صالح.");
  }
  const slug = String(body.slug ?? "").trim();
  const number = normalizeOrderNumber(String(body.number ?? ""));
  const phones = phoneCandidates(String(body.phone ?? ""));
  if (!slug) return fail(400, "missing_store", "مفيش متجر محدد.");
  if (number.length < 4) return fail(400, "bad_number", "رقم الأوردر ناقص — خدي أول 8 حروف من اللينك.");
  if (!phones.length) return fail(400, "bad_phone", "اكتبي رقم الموبايل اللي طلبتي بيه.");

  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (page.error) return fail(400, "store_read_failed", page.error.message);
  const store = page.data as { id: string; workspace_id: string } | null;
  if (!store) return fail(404, "store_not_found", "المتجر مش موجود.");

  // The order is asked for by its own number, not found by scanning the customer's recent history. The
  // number she reads back is the start of the order's uuid, and a uuid prefix is a closed range — so the
  // database answers with the row, and an order older than her last twenty is not reported as missing.
  const range = uuidPrefixRange(number);
  const rows = await sb
    .from("landing_orders")
    .select("id,status,created_at,total,bundle,governorate")
    .eq("workspace_id", store.workspace_id)
    .in("phone", phones)
    .gte("id", range?.from ?? "")
    .lt("id", range?.to ?? "z")
    .order("created_at", { ascending: false })
    .limit(5);
  if (rows.error) return fail(500, "orders_read_failed", "مش قادرين نقرا الأوردرات دلوقتي — جرّبي تاني بعد شوية.");

  const found = matchOrder((rows.data ?? []) as TrackedOrder[], number);
  if (!found) {
    return NextResponse.json({
      ok: true,
      found: false,
      message: "مفيش أوردر بالرقم والموبايل دول. راجعي رقم الأوردر من رسالة التأكيد، والموبايل اللي طلبتي بيه.",
    });
  }

  return NextResponse.json({
    ok: true,
    found: true,
    order: {
      number: found.id.slice(0, 8),
      status: found.status,
      statusLabel: orderStatusLabel(found.status),
      createdAt: found.created_at,
      total: found.total,
      bundle: found.bundle,
      governorate: found.governorate,
    },
  });
}
