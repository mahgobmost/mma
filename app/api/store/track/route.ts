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
  // The number she has is the shop's own: «1», «12». It used to be a uuid prefix of at least four
  // characters, and this guard cut anything shorter before the lookup ran — the order number on her
  // receipt was rejected by the page that asks for it, and the message told her to cut eight characters
  // out of a link she had never seen. An empty box is the only thing left to refuse.
  if (!number) return fail(400, "bad_number", "اكتب رقم الأوردر اللي في رسالة التأكيد، ومعاه رقم الموبايل اللي طلبت بيه.");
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

  // The order is asked for by its own number, not found by scanning the customer's recent history.
  //
  // The number the customer reads back is the order's own (`order_no`), and that is what this looks for
  // first: it is the number on the receipt, it survives a reissue, and it does not depend on the shape of
  // a uuid. A prefix of the id is the fallback, for the orders placed before the column existed and for a
  // database that has not had the migration yet — a lookup that fails on a missing column must not turn
  // into «مفيش أوردر», which is a wrong answer to a customer who has one.
  const COLUMNS = "id,status,created_at,total,bundle,governorate";
  const byNumber = await sb
    .from("landing_orders")
    .select(`${COLUMNS},order_no`)
    .eq("workspace_id", store.workspace_id)
    .in("phone", phones)
    .eq("order_no", number)
    .order("created_at", { ascending: false })
    .limit(5);

  // Both reads answer the same row shape; only the first one asks for the extra column.
  let rows: { data: unknown[] | null; error: { message?: string } | null } = byNumber as unknown as { data: unknown[] | null; error: { message?: string } | null };
  let found: TrackedOrder | null = null;
  if (!byNumber.error) {
    const hit = ((byNumber.data ?? []) as unknown as TrackedOrder[])[0] ?? null;
    // The phone is part of the question, so a match on the number alone is already hers — but the row is
    // still checked against the number she typed, in case the column holds a longer form of it.
    found = hit && matchOrder([hit], number) ? hit : null;
  }
  if (byNumber.error || !found) {
    // The prefix of the id: a closed range, so the database answers with the row and an order older than
    // her last twenty is not reported as missing. This is also the path a database without `order_no`
    // takes — the read above fails, and this one still answers.
    const range = uuidPrefixRange(number);
    // A receipt number is «1», and a uuid prefix it is not. This read used to run anyway, with an empty
    // string for the bound: `id >= ''` is not a uuid, Postgres refuses it, and a customer who typed the
    // number on her receipt — or the wrong phone — got a 500 instead of «مفيش أوردر بالرقم ده». The
    // fallback only runs when there is a prefix to look for.
    if (!range) {
      return NextResponse.json({
        ok: true,
        found: false,
        message: "مفيش أوردر بالرقم والموبايل دول. راجعي رقم الأوردر من رسالة التأكيد، والموبايل اللي طلبتي بيه.",
      });
    }
    rows = (await sb
      .from("landing_orders")
      .select(COLUMNS)
      .eq("workspace_id", store.workspace_id)
      .in("phone", phones)
      .gte("id", range.from)
      .lt("id", range.to)
      .order("created_at", { ascending: false })
      .limit(5)) as unknown as { data: unknown[] | null; error: { message?: string } | null };
    if (rows.error) return fail(500, "orders_read_failed", "مش قادرين نقرا الأوردرات دلوقتي — جرّبي تاني بعد شوية.");
    found = matchOrder((rows.data ?? []) as TrackedOrder[], number);
  }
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
