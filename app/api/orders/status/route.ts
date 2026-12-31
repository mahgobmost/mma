// One order, one legal move.
//
// The dashboard could read orders and export them, and nothing could change one: an order placed in
// December was still `new` in March, so the delivery rate measured rows that never moved. This is
// the one place a move is made, and it is made under the caller's own token so the database's own
// update rule decides whether they may.
//
// A move that is not allowed is refused with both ends named — never a silent write that leaves the
// funnel lying.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { normalizeStatus, stampField, transitionProblem } from "../../../../lib/cod/lifecycle";
import { collectedInput, paymentAfterCollection } from "../../../../lib/cod/collection";
import { humanWriteError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: { orderId?: string; status?: string; paymentStatus?: string; courier?: string; codCollected?: number | string; note?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }

  const orderId = String(body.orderId ?? "").trim();
  const requested = String(body.status ?? "").trim();
  const requestedPayment = String(body.paymentStatus ?? "").trim();
  // The collected cash is a request of its own: a delivered parcel's amount can be corrected without
  // the parcel moving, and a move to «تم التوصيل» can carry the amount in the same call.
  const askedCollected = body.codCollected !== undefined && body.codCollected !== null;
  if (!orderId) return NextResponse.json({ ok: false, code: "missing_order", message: "محتاج رقم الأوردر." }, { status: 400 });
  // A payment state, an order state and the collected cash are three different facts about the same
  // order. A call may ask one, another, or several; a call that asks none is a mistake and is named.
  if (!requested && !requestedPayment && !askedCollected) {
    return NextResponse.json({ ok: false, code: "missing_status", message: "محتاج الحالة الجديدة." }, { status: 400 });
  }

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const read = await sb.from("landing_orders").select("id,status,ship_attempts,workspace_id,total,payment_status").eq("id", orderId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, code: "order_read_failed", message: humanWriteError(read.error) }, { status: 400 });
  const current = read.data as { id: string; status: string; ship_attempts: number | null; workspace_id: string | null; total: number | null; payment_status: string | null } | null;
  if (!current) {
    return NextResponse.json({ ok: false, code: "order_not_found", message: `مفيش أوردر بالرقم ${orderId}، أو مش من حقك تشوفه.` }, { status: 404 });
  }

  // The money side. Its five states are the reference's own, and a value outside them is refused here
  // as well as at the database, so a typo cannot invent a sixth state no tab would ever show.
  const PAYMENT_STATES = ["unpaid", "paid", "payment_failed", "refund_pending", "refunded"];
  if (requestedPayment && !PAYMENT_STATES.includes(requestedPayment)) {
    return NextResponse.json(
      { ok: false, code: "unknown_payment_status", message: `حالة الدفع «${requestedPayment}» مش معروفة. الحالات: ${PAYMENT_STATES.join(" · ")}` },
      { status: 400 },
    );
  }
  const target = requested ? normalizeStatus(requested) : null;
  if (requested && !target) return NextResponse.json({ ok: false, code: "unknown_status", message: requested }, { status: 400 });

  const problem = requested ? transitionProblem(current.status, requested) : null;
  if (problem) return NextResponse.json({ ok: false, ...problem, from: current.status, to: requested }, { status: 409 });

  // The state the order will be in when this write lands. The collected amount is checked against
  // that state and not the old one, because marking a parcel delivered and writing its cash is one
  // move — and against the order's own total, so the drawer cannot hold more than the invoice.
  const collected = askedCollected
    ? collectedInput(body.codCollected, { total: current.total, status: target ?? current.status })
    : null;
  if (collected && !collected.ok) {
    return NextResponse.json({ ok: false, code: collected.code, message: collected.message }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (target) {
    patch.status = target;
    const stamp = stampField(target);
    if (stamp) patch[stamp] = new Date().toISOString();
    // Every shipping is an attempt: the second one costs a second shipping fee, and that is exactly
    // the number the COD report calls "الشحن المكرر".
    if (target === "shipped") patch.ship_attempts = (current.ship_attempts ?? 0) + 1;
    if (target === "returned" && (current.ship_attempts ?? 0) === 0) patch.ship_attempts = 1;
    if (typeof body.courier === "string" && body.courier.trim()) patch.courier = body.courier.trim();
  }
  if (requestedPayment) patch.payment_status = requestedPayment;
  if (collected?.ok) {
    patch.cod_collected = collected.amount;
    // The cash and the flag are one fact: writing the collected amount without moving `payment_status`
    // left every list saying «في انتظار الدفع» about an order the courier had already settled.
    // The order's own state is passed in: a refund is a fact about the money, and writing the cash that
    // came in before it must not overwrite it.
    const payment = paymentAfterCollection(collected.amount, requestedPayment, current.payment_status);
    if (payment) patch.payment_status = payment;
  }

  // The status is part of the filter, so a row that moved between the read and the write is reported
  // as a conflict instead of being overwritten from a stale state.
  const write = await sb.from("landing_orders").update(patch).eq("id", orderId).eq("status", current.status).select("id,status");
  if (write.error) return NextResponse.json({ ok: false, code: "status_write_failed", message: humanWriteError(write.error) }, { status: 400 });
  if (!write.data || write.data.length === 0) {
    return NextResponse.json(
      { ok: false, code: "status_changed_elsewhere", message: "الأوردر اتغيّر من مكان تاني بعد ما قريته — اقراه تاني وجرّب." },
      { status: 409 },
    );
  }

  // The move goes into the parcel's trail as well as onto its row: the timeline on the order page is
  // built from these events, and a status with no event behind it is a status nobody can explain.
  if (target && current.workspace_id) {
    const event = await sb.from("order_tracking_events").insert({
      workspace_id: current.workspace_id,
      order_id: orderId,
      status: target,
      // What the merchant typed about this move, if anything. A cancellation records its reason here,
      // so the trail says why the parcel stopped instead of only that it did.
      note:
        typeof body.note === "string" && body.note.trim()
          ? body.note.trim().slice(0, 300)
          : typeof body.courier === "string" && body.courier.trim()
            ? `شركة الشحن: ${body.courier.trim()}`
            : null,
    })
    // Read back, because a refused insert comes back with no error and no row: the move would be
    // recorded on the order and missing from its trail, and the timeline is what explains the status.
    .select("id");
    if (event.error || !((event.data ?? []) as unknown[]).length) {
      return NextResponse.json(
        { ok: true, orderId, from: current.status, to: target, wrote: Object.keys(patch), tracking: false, trackingError: event.error ? humanWriteError(event.error) : "الحدث ماتسجّلش في سجل الشحنة" },
        { status: 200 },
      );
    }
  }

  return NextResponse.json({
    ok: true,
    orderId,
    from: current.status,
    to: target ?? undefined,
    paymentStatus: requestedPayment || undefined,
    codCollected: collected?.ok ? collected.amount : undefined,
    wrote: Object.keys(patch),
    tracking: Boolean(target),
  });
}
