// Recording a waybill, and the event that goes with it.
//
// The desk types the number the courier gave it; we do not invent one. When the number is left empty
// the order keeps its own reference (`MM-…`) and the row stays honest about which is which — the
// label prints the reference, never a courier number we made up.
//
// Every waybill write also writes a tracking event, so the trail starts at the moment the parcel was
// handed over instead of at the next status change.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { stampField, transitionProblem } from "../../../../lib/cod/lifecycle";
import { humanError } from "@/lib/ui/error-text";
import { actorLabelOf } from "@/lib/orders/trail";
import { callerOf, canEditWorkspace, forbiddenEdit } from "@/lib/api/workspace-guard";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");

  const auth = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/orders/waybill");
  if (blocked) return blocked;
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  let body: { orderId?: string; waybillNo?: string; courier?: string; note?: string; status?: string; clear?: boolean; moveTo?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الطلب مش JSON صالح.");
  }

  const orderId = String(body.orderId ?? "").trim();
  if (!orderId) return fail(400, "missing_order", "مفيش رقم أوردر في الطلب.");

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const read = await sb
    .from("landing_orders")
    .select("id,workspace_id,status,waybill_no,courier,ship_attempts")
    .eq("id", orderId)
    .maybeSingle();
  if (read.error) return fail(400, "order_read_failed", humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  const current = read.data as { id: string; workspace_id: string | null; status: string; waybill_no: string | null; courier: string | null; ship_attempts: number | null } | null;
  if (!current || !current.workspace_id) return fail(404, "order_not_found", "الأوردر مش موجود أو مش من حقك.");

  // A viewer reads the order desk; moving an order, its money, its waybill or its marks is an editor's
  // act. The policy refuses the write either way — this is what turns the refusal into a sentence the
  // person can act on instead of a screen that says «اتحفظ» over a row that never changed.
  const editor = await callerOf(request);
  if (!editor.ok) return editor.response;
  if (!canEditWorkspace(editor.caller, current.workspace_id)) return forbiddenEdit();

  const waybillNo = String(body.waybillNo ?? "").trim().slice(0, 60);
  const courier = String(body.courier ?? "").trim().slice(0, 60);
  const note = String(body.note ?? "").trim().slice(0, 400);
  const status = String(body.status ?? "").trim().slice(0, 30);
  // المسح قرار صريح: تفريغ الخانتين و«حفظ» مش مسح — ده كان بيرجع «مفيش حاجة تتكتب» ومالوش مخرج.
  const clear = body.clear === true;
  // الحالة مابتتغيّرش بالحفظ: النقل بيحصل لما الشاشة تطلبه بالاسم (`moveTo`)، والزرار بيقول ده قبل الدوس.
  const moveTo = String(body.moveTo ?? "").trim().slice(0, 30);

  if (!clear && !waybillNo && !courier && !note && !status) return fail(400, "nothing_to_write", "مفيش حاجة تتكتب — اكتب رقم البوليصة أو شركة الشحن.");

  const patch: Record<string, unknown> = {};
  if (clear) {
    patch.waybill_no = null;
    patch.waybill_at = null;
    patch.courier = null;
  } else {
    if (waybillNo && waybillNo !== current.waybill_no) {
      patch.waybill_no = waybillNo;
      patch.waybill_at = new Date().toISOString();
    }
    if (courier && courier !== current.courier) patch.courier = courier;
  }

  // Recording a number is not shipping a parcel. The move happens only when the screen asks for it by
  // name, through the same state machine the desk's buttons use — an order already past shipping keeps
  // its status, and saving a number late never drags a delivered parcel back to `shipped`.
  let moved = false;
  const nextStatus = clear ? "" : moveTo;
  if (nextStatus && !transitionProblem(current.status, nextStatus)) {
    patch.status = nextStatus;
    const stamp = stampField("shipped");
    if (stamp) patch[stamp] = new Date().toISOString();
    patch.ship_attempts = (current.ship_attempts ?? 0) + 1;
    moved = true;
  }

  if (Object.keys(patch).length > 0) {
    const write = await sb.from("landing_orders").update(patch).eq("id", orderId).select("id,waybill_no,waybill_at,courier").maybeSingle();
    if (write.error) {
      const duplicate = /duplicate key|unique/i.test(write.error.message);
      return fail(
        400,
        duplicate ? "waybill_taken" : "waybill_write_failed",
        duplicate ? "رقم البوليصة ده مسجل على أوردر تاني في نفس المساحة — راجع الرقم." : write.error.message,
      );
    }
  }

  // The trail: what changed, when, and by whom. A note with no status is still an event — «كلمتها،
  // مش بترد» is the sentence the next attempt needs.
  // مين رفع البوليصة جزء من الحدث: البوليصة اللي بلا صاحب بتبقى شحنة محدش عارف مين بعتها.
  const raiser = await sb.auth.getUser();
  const event = await sb.from("order_tracking_events").insert({
    workspace_id: current.workspace_id,
    order_id: orderId,
    created_by: raiser.data.user?.id ?? null,
    actor_label: actorLabelOf(raiser.data.user),
    status: status || (moved ? "shipped" : current.status),
    note:
      note ||
      (clear
        ? "البوليصة اتشالت من الأوردر — الحالة زي ما هي."
        : waybillNo
          ? `بوليصة ${waybillNo}${courier ? ` — ${courier}` : ""}`
          : courier
            ? `شركة الشحن: ${courier}`
            : null),
  })
  // Read back: a refused insert returns no error and no row, and a waybill with no event behind it is
  // a parcel whose trail starts in the middle.
  .select("id");
  if (event.error || !((event.data ?? []) as unknown[]).length) {
    return fail(400, "tracking_write_failed", event.error ? humanError(event.error, "مقدرناش نكمّل الطلب — جرّب تاني.") : "حدث البوليصة ماتسجّلش في سجل الشحنة");
  }

  return NextResponse.json({
    ok: true,
    waybillNo: patch.waybill_no ?? current.waybill_no,
    courier: patch.courier ?? current.courier,
    from: current.status,
    to: moved ? nextStatus : current.status,
    moved,
  });
}
