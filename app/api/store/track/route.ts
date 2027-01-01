// Where is my order: one customer, one order number, one phone.
//
// The lookup runs on the server with the service reader because a customer has no session and the
// orders table is closed to the anonymous key — the same reason the thank-you page reads on the server.
// Only the fields a customer needs come back: status, what she ordered, the total and the day. Her
// address and anyone else's order never leave the database.
import { NextResponse } from "next/server";
import { isConfigured } from "../../../../lib/config";
import { publicReader } from "../../../../lib/landing/public-reader";
import { normalizeOrderNumber, orderStatusLabel, phoneCandidates } from "../../../../lib/store/track";
import { customerMoneyLine, paymentStateOf } from "../../../../lib/orders/parity";
import { humanError } from "@/lib/ui/error-text";
import { TRACK_LIMIT_PER_HOUR, TRACK_WINDOW_MS, trackVerdict } from "@/lib/orders/track-limit";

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
  // What she typed, untouched: the number from her receipt («2») or the order's id as she pasted it. The
  // function reads both; normalising here first would have thrown away the id and left only its digits.
  const typed = String(body.number ?? "").trim();
  const number = normalizeOrderNumber(typed);
  const phones = phoneCandidates(String(body.phone ?? ""));
  if (!slug) return fail(400, "missing_store", "مفيش متجر محدد.");
  // The number she has is the shop's own: «1», «12». It used to be a uuid prefix of at least four
  // characters, and this guard cut anything shorter before the lookup ran — the order number on her
  // receipt was rejected by the page that asks for it, and the message told her to cut eight characters
  // out of a link she had never seen. An empty box is the only thing left to refuse.
  if (!number) return fail(400, "bad_number", "اكتب رقم الأوردر اللي في رسالة التأكيد، ومعاه رقم الموبايل اللي طلبت بيه.");
  if (!phones.length) return fail(400, "bad_phone", "اكتب رقم الموبايل اللي طلبت بيه.");

  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (page.error) return fail(400, "store_read_failed", humanError(page.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  const store = page.data as { id: string; workspace_id: string } | null;
  if (!store) return fail(404, "store_not_found", "المتجر مش موجود.");

  // الحد بيتقاس قبل السؤال: كل محاولة تتبع بتخمّن رقم أوردر وموبايل، ومحدش كان بيعدّها. العدّ في
  // القاعدة (`order_limit_events`) لأن عدّاد في الذاكرة بيبدأ من الصفر مع كل instance.
  const ip = ((request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "").split(",")[0] ?? "").trim() || null;
  if (ip) {
    const since = new Date(Date.now() - TRACK_WINDOW_MS).toISOString();
    const seen = await sb
      .from("order_limit_events")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", store.workspace_id)
      .eq("scope", "track")
      .eq("ip", ip)
      .gte("at", since);
    const verdict = trackVerdict({ count: seen.count ?? null, counted: !seen.error });
    // **كل** محاولة بتتسجل، مش المرفوضة بس. العدّاد كان بيزوّد على الرفض فقط، فالشجرة اللي بتعدّ ماكانتش
    // بتكبر أبدًا: ٢١ نداء متتالي كلهم ٢٠٠ والحد مكانش موجود. التسجيل قبل القرار عشان المحاولة اللي
    // بتعدّي تتحسب برضه، والقرار على العدّ اللي قبلها.
    const recorded = await sb
      .from("order_limit_events")
      .insert({ workspace_id: store.workspace_id, scope: "track", hit_count: seen.count ?? null, ip, phone_key: null })
      .select("id");
    if (recorded.error) console.error(`store/track: limit_event_not_written: ${recorded.error.message}`);
    if (!verdict.allowed) return fail(429, verdict.code, verdict.message);
  }

  // One function answers the whole question: the shop, the number on the receipt, the phone. RLS answered
  // `[]` to the anonymous key, so the reads below used to look correct and find nothing — every customer was
  // told «مفيش أوردر» about an order that exists. The function is `security definer` and returns the public
  // columns of one row and nothing else, so the table stays closed and the question still gets an answer.
  //
  // Both shapes of the number go through it — the short number and the id — so the two cannot take
  // different roads again: one used to crash on an empty uuid bound (500) while the other found nothing.
  const tracked = await sb.rpc("track_order", { p_slug: slug, p_number: typed, p_phone: String(body.phone ?? "") });
  if (tracked.error) return fail(500, "orders_read_failed", "مش قادرين نقرا الأوردرات دلوقتي — جرّب تاني بعد شوية.");
  const hit = ((tracked.data ?? []) as Array<{
    order_no: number | null;
    status: string;
    payment_status: string | null;
    total: number | string | null;
    created_at: string;
    bundle: string | null;
    governorate: string | null;
    // `0197` added it. A database that has not run the migration answers without the key, and the money
    // line then falls back to the payment state instead of failing the whole read.
    refunded?: number | string | null;
  }>)[0] ?? null;
  if (!hit) {
    return NextResponse.json({
      ok: true,
      found: false,
      message: "مفيش أوردر بالرقم والموبايل دول. راجع رقم الأوردر من رسالة التأكيد، والموبايل اللي طلبت بيه.",
    });
  }

  const refunded = hit.refunded === null || hit.refunded === undefined ? 0 : Number(hit.refunded);
  const money = customerMoneyLine({
    status: hit.status,
    payment_status: hit.payment_status,
    total: hit.total === null || hit.total === undefined ? null : Number(hit.total),
    refunded: Number.isFinite(refunded) ? refunded : 0,
  });

  return NextResponse.json({
    ok: true,
    found: true,
    order: {
      number: hit.order_no === null ? "" : String(hit.order_no),
      status: hit.status,
      // The line the customer reads first. It answers both of her questions in one sentence when there is
      // money to talk about: «اتسلّم — وفلوسك اتردت لك: ٣٩٩ ج.م». A parcel that arrived and cash that came
      // back are two different facts, and the old answer carried only the first.
      statusLabel: money
        ? `${orderStatusLabel(hit.status)} — و${money}`
        : orderStatusLabel(hit.status),
      createdAt: hit.created_at,
      // `numeric` comes back as a number or as its decimal text; the page prints money either way, and a
      // string would have been compared against `null` and printed raw.
      total: hit.total === null || hit.total === undefined ? null : Number(hit.total),
      bundle: hit.bundle,
      governorate: hit.governorate,
      // Where her money stands, said in the shop's own words. A refunded order used to answer «اتسلّم»
      // and nothing else, so a customer whose cash had gone back read that her parcel arrived and heard
      // nothing about the refund.
      payment: paymentStateOf(hit.payment_status),
      // Kept as its own field as well, so a screen that renders the money separately does not have to
      // parse it back out of the label.
      money,
    },
  });
}
