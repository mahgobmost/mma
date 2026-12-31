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
import { humanWriteError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: { orderId?: string; status?: string; paymentStatus?: string; courier?: string; codCollected?: number; note?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }

  const orderId = String(body.orderId ?? "").trim();
  const requested = String(body.status ?? "").trim();
  const requestedPayment = String(body.paymentStatus ?? "").trim();
  if (!orderId) return NextResponse.json({ ok: false, code: "missing_order", message: "محتاج رقم الأوردر." }, { status: 400 });
  // A payment state and an order state are two different questions about the same order. A call may
  // ask one, the other, or both; a call that asks neither is a mistake and is named as one.
  if (!requested && !requestedPayment) {
    return NextResponse.json({ ok: false, code: "missing_status", message: "محتاج الحالة الجديدة." }, { status: 400 });
  }

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const read = await sb.from("landing_orders").select("id,status,ship_attempts,workspace_id").eq("id", orderId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, code: "order_read_failed", message: humanWriteError(read.error) }, { status: 400 });
  const current = read.data as { id: string; status: string; ship_attempts: number | null; workspace_id: string | null } | null;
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
  if (!requested) {
    const payWrite = await sb.from("landing_orders").update({ payment_status: requestedPayment }).eq("id", orderId).select("id,payment_status");
    if (payWrite.error) return NextResponse.json({ ok: false, code: "payment_write_failed", message: humanWriteError(payWrite.error) }, { status: 400 });
    if (!payWrite.data || payWrite.data.length === 0) {
      return NextResponse.json({ ok: false, code: "order_not_found", message: "مفيش أوردر بالرقم ده، أو مش من حقك تعدله." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, orderId, paymentStatus: requestedPayment });
  }

  const problem = transitionProblem(current.status, requested);
  if (problem) return NextResponse.json({ ok: false, ...problem, from: current.status, to: requested }, { status: 409 });

  const target = normalizeStatus(requested);
  if (!target) return NextResponse.json({ ok: false, code: "unknown_status", message: requested }, { status: 400 });

  const patch: Record<string, unknown> = { status: target };
  if (requestedPayment) patch.payment_status = requestedPayment;
  const stamp = stampField(target);
  if (stamp) patch[stamp] = new Date().toISOString();
  // Every shipping is an attempt: the second one costs a second shipping fee, and that is exactly
  // the number the COD report calls "الشحن المكرر".
  if (target === "shipped") patch.ship_attempts = (current.ship_attempts ?? 0) + 1;
  if (target === "returned" && (current.ship_attempts ?? 0) === 0) patch.ship_attempts = 1;
  if (typeof body.courier === "string" && body.courier.trim()) patch.courier = body.courier.trim();
  if (typeof body.codCollected === "number" && Number.isFinite(body.codCollected)) patch.cod_collected = Math.round(body.codCollected);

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
  if (current.workspace_id) {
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
    });
    if (event.error) {
      return NextResponse.json(
        { ok: true, orderId, from: current.status, to: target, wrote: Object.keys(patch), tracking: false, trackingError: humanWriteError(event.error) },
        { status: 200 },
      );
    }
  }

  return NextResponse.json({ ok: true, orderId, from: current.status, to: target, paymentStatus: requestedPayment || undefined, wrote: Object.keys(patch), tracking: true });
}
