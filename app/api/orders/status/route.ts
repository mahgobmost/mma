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
import { paymentAfterReturn, paymentFromReturns } from "@/lib/orders/return-money";
import { auditRow } from "@/lib/audit/events";
import { humanWriteError } from "@/lib/ui/error-text";
import { actorLabelOf } from "@/lib/orders/trail";
import { callerOf, canEditWorkspace, forbiddenEdit } from "@/lib/api/workspace-guard";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  const auth = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/orders/status");
  if (blocked) return blocked;
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: { orderId?: string; status?: string; paymentStatus?: string; courier?: string; codCollected?: number | string; clearCollected?: boolean; note?: string; reason?: string };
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
  // المسار العكسي: التحصيل اللي اتسجل بالغلط لازم يترجع. من غير كده الغلطة بتبقى دائمة.
  const askedClear = body.clearCollected === true;
  if (!requested && !requestedPayment && !askedCollected && !askedClear) {
    return NextResponse.json({ ok: false, code: "missing_status", message: "محتاج الحالة الجديدة." }, { status: 400 });
  }

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // `cod_collected` مقروء هنا كمان: المرتجع اللي بيتفتح من «تم الإرجاع» بيسجّل المبلغ اللي **اتحصّل
  // فعلًا**، مش إجمالي الأوردر — والإجمالي مش دليل على إن الفلوس دخلت.
  const read = await sb.from("landing_orders").select("id,status,ship_attempts,workspace_id,total,payment_status,cod_collected").eq("id", orderId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, code: "order_read_failed", message: humanWriteError(read.error) }, { status: 400 });
  const current = read.data as {
    id: string;
    status: string;
    ship_attempts: number | null;
    workspace_id: string | null;
    total: number | null;
    payment_status: string | null;
    cod_collected?: number | null;
  } | null;
  if (!current) {
    return NextResponse.json({ ok: false, code: "order_not_found", message: `مفيش أوردر بالرقم ${orderId}، أو مش من حقك تشوفه.` }, { status: 404 });
  }

  // A viewer reads the order desk; moving an order, its money, its waybill or its marks is an editor's
  // act. The policy refuses the write either way — this is what turns the refusal into a sentence the
  // person can act on instead of a screen that says «اتحفظ» over a row that never changed.
  const editor = await callerOf(request);
  if (!editor.ok) return editor.response;
  if (!canEditWorkspace(editor.caller, current.workspace_id)) return forbiddenEdit();

  // The money side. Its five states are the reference's own, and a value outside them is refused here
  // as well as at the database, so a typo cannot invent a sixth state no tab would ever show.
  const PAYMENT_STATES = ["unpaid", "paid", "payment_failed", "refund_pending", "refunded"];
  if (requestedPayment && !PAYMENT_STATES.includes(requestedPayment)) {
    return NextResponse.json(
      { ok: false, code: "unknown_payment_status", message: `حالة الدفع «${requestedPayment}» مش معروفة. الحالات: ${PAYMENT_STATES.join(" · ")}` },
      { status: 400 },
    );
  }
  // 0305: القاعدة بترفض `paid` من غير دليل (مبلغ > 0 أو وقت دفع أو دفع أونلاين). فالمسار يرفضه هنا
  // برسالة تقول للمستخدم يعمل إيه، بدل ما يوصله خطأ قيد من القاعدة بعد ما يكون داس.
  if (requestedPayment === "paid" && !askedCollected) {
    const evidence = await sb.from("landing_orders").select("cod_collected,paid_at,payment_method").eq("id", orderId).maybeSingle();
    const row = (evidence.data ?? null) as { cod_collected?: number | null; paid_at?: string | null; payment_method?: string | null } | null;
    const online = ["card", "online", "wallet", "instapay"].includes(String(row?.payment_method ?? "").toLowerCase());
    // مش `?? 0`: صفر مكتوب بيقول «اتحصّل صفر» والمجهول مش صفر. الرقم لازم يكون موجود وأكبر من صفر.
    const collectedAmount = Number(row?.cod_collected ?? NaN);
    const hasAmount = Number.isFinite(collectedAmount) && collectedAmount > 0;
    const hasWhen = Boolean(row?.paid_at);
    if (!hasAmount && !hasWhen && !online) {
      return NextResponse.json(
        {
          ok: false,
          code: "payment_needs_evidence",
          message: "«مدفوع» محتاج مبلغ أو وقت دفع. استخدم «سجّل التحصيل» واكتب المبلغ — التحصيل بيسجل المبلغ والوقت مع الحالة في خطوة واحدة.",
        },
        { status: 409 },
      );
    }
  }

  const target = requested ? normalizeStatus(requested) : null;
  if (requested && !target) return NextResponse.json({ ok: false, code: "unknown_status", message: requested }, { status: 400 });

  const problem = requested ? transitionProblem(current.status, requested) : null;
  if (problem) return NextResponse.json({ ok: false, ...problem, from: current.status, to: requested }, { status: 409 });

  // الرجوع لـ«تحت المراجعة» تصحيح رقم مش إلغاء شحنة: بسبب مكتوب إلزامي، وممنوع لو فيه فلوس أو مرتجع.
  // السبب بيفضل في السجل الزمني، فالأثر مابيضيعش — اللي بيتصلّح هو الرقم اللي بيقول «اتشحن».
  let rollbackReason = "";
  if (target === "new" && normalizeStatus(current.status) === "shipped") {
    rollbackReason = String(body.reason ?? body.note ?? "").trim().slice(0, 300);
    if (!rollbackReason) {
      return NextResponse.json(
        {
          ok: false,
          code: "reason_required",
          message: "الرجوع لـ«تحت المراجعة» محتاج سبب مكتوب — السبب هو اللي بيفسّر الرقم اللي اتصلّح.",
        },
        { status: 400 },
      );
    }
    const money = await sb.from("landing_orders").select("cod_collected,paid_at,payment_status").eq("id", orderId).maybeSingle();
    if (money.error) {
      return NextResponse.json(
        { ok: false, code: "rollback_check_failed", message: "مقدرناش نتأكد من فلوس الأوردر — ماتغيّرش حاجة. جرّب تاني.", detail: money.error.message },
        { status: 400 },
      );
    }
    const row = (money.data ?? null) as { cod_collected?: number | null; paid_at?: string | null; payment_status?: string | null } | null;
    const collected = Number(row?.cod_collected ?? NaN);
    const hasMoney = (Number.isFinite(collected) && collected > 0) || Boolean(row?.paid_at) || ["paid", "refund_pending", "refunded"].includes(String(row?.payment_status ?? ""));
    const returns = await sb.from("store_returns").select("id").eq("order_id", orderId).limit(1);
    if (returns.error) {
      return NextResponse.json(
        { ok: false, code: "rollback_check_failed", message: "مقدرناش نتأكد من مرتجعات الأوردر — ماتغيّرش حاجة. جرّب تاني.", detail: returns.error.message },
        { status: 400 },
      );
    }
    const hasReturn = (returns.data ?? []).length > 0;
    if (hasMoney || hasReturn) {
      return NextResponse.json(
        {
          ok: false,
          code: "rollback_blocked",
          message: hasMoney
            ? "مش هينفع نرجّعه: الأوردر ده اتحصّل منه فلوس. صلّح المبلغ أو اعمل مرتجع، وبعدها الحالة تتغيّر."
            : "مش هينفع نرجّعه: فيه مرتجع مسجّل على الأوردر. اقفل المرتجع الأول، وبعدها الحالة تتغيّر.",
          from: current.status,
          to: target,
        },
        { status: 409 },
      );
    }
  }

  // The state the order will be in when this write lands. The collected amount is checked against
  // that state and not the old one, because marking a parcel delivered and writing its cash is one
  // move — and against the order's own total, so the drawer cannot hold more than the invoice.
  const collected = askedCollected && !askedClear
    ? collectedInput(body.codCollected, { total: current.total, status: target ?? current.status })
    : null;
  if (collected && !collected.ok) {
    return NextResponse.json({ ok: false, code: collected.code, message: collected.message }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (target) {
    patch.status = target;
    // ختم الحالة في `STAMP_FIELD`، **إلا** المرتجع: `order_mark_returned` هي اللي بتختمه وتكتب الحدث
    // في نفس الترتيب. الكتابة من هنا كانت بتدهس تاريخ الاستلام وتخلي مسارين على حقل واحد.
    const stamp = stampField(target);
    if (stamp && target !== "returned") patch[stamp] = new Date().toISOString();
    // Every shipping is an attempt: the second one costs a second shipping fee, and that is exactly
    // the number the COD report calls "الشحن المكرر".
    if (target === "shipped") patch.ship_attempts = (current.ship_attempts ?? 0) + 1;
    if (target === "returned" && (current.ship_attempts ?? 0) === 0) patch.ship_attempts = 1;
    if (typeof body.courier === "string" && body.courier.trim()) patch.courier = body.courier.trim();
  }
  if (requestedPayment) patch.payment_status = requestedPayment;
  if (askedClear) {
    // التلاتة مع بعض أو ولا حاجة: مبلغ من غير علم، أو علم من غير مبلغ، هو نفس التناقض اللي بنصلحه.
    patch.cod_collected = null;
    patch.payment_status = "unpaid";
    patch.paid_at = null;
  }
  if (collected?.ok) {
    patch.cod_collected = collected.amount;
    // The cash and the flag are one fact: writing the collected amount without moving `payment_status`
    // left every list saying «في انتظار الدفع» about an order the courier had already settled.
    // The order's own state is passed in: a refund is a fact about the money, and writing the cash that
    // came in before it must not overwrite it.
    const payment = paymentAfterCollection(collected.amount, requestedPayment, current.payment_status);
    if (payment) patch.payment_status = payment;
  }

  // أوردر رجع والفلوس لسه مسجّلة «مدفوع»: الاسترداد بقى مستحق. من غير السطر ده الصف بيفضل `paid`
  // والتقرير بيحسب الـ414 إيراد على أوردر رجع. `refunded` مسجّل يدويًا بيفضل زي ما هو.
  if (patch.status) {
    const afterReturn = paymentAfterReturn(String(patch.status), typeof patch.payment_status === "string" ? patch.payment_status : current.payment_status);
    if (afterReturn) patch.payment_status = afterReturn;
  }

  // تاريخ التحصيل: التحصيل اللي من غير تاريخ رقم مش قابل للمراجعة — التاجر مش عارف الفلوس دخلت امتى.
  // والعمود بيوصل بمايغريشن (`0299`)، فالصف اللي بيتكتب قبلها بيترفض بـ42703؛ النداء بيتكرر من غير
  // العمود بدل ما يقع — نفس اللي بيتعمل مع عمود الإيميل في مسار المتجر.
  const nextPayment = typeof patch.payment_status === "string" ? patch.payment_status : current.payment_status;
  const paymentBecamePaid = nextPayment === "paid" && current.payment_status !== "paid";
  const paymentLeftPaid = nextPayment !== "paid" && current.payment_status === "paid";
  if (paymentBecamePaid) patch.paid_at = new Date().toISOString();
  if (paymentLeftPaid) patch.paid_at = null;

  // The status is part of the filter, so a row that moved between the read and the write is reported
  // as a conflict instead of being overwritten from a stale state.
  // «تم الإرجاع» بتسجّل المرتجع **قبل** ما الحالة تتغيّر.
  //
  // قبل كده الحالة كانت بتتكتب الأول، والمرتجع بيتسجل بعدها، وفشل تسجيله كان بيتكتب في اللوج بس
  // والرد يقول نجاح. النتيجة اتشافت على الحي: أوردرين `returned` واحد منهم `payment_status = paid`
  // و`store_returns` **فاضي** — يعني فلوس محصّلة على شحنة رجعت، ولا سجل يقول إنها رجعت.
  //
  // دلوقتي: المرتجع بيتسجل أولًا؛ لو ماتسجلش، الحالة **مابتتغيّرش** والرد بيقول السبب بنص القاعدة.
  // مفيش حالة «رجعت» بلا سجل.
  if (patch.status === "returned") {
    const existing = await sb
      .from("store_returns")
      .select("id,status")
      .eq("order_id", orderId)
      .in("status", ["requested", "approved", "received", "refund_pending"])
      .limit(1);
    if (existing.error) {
      return NextResponse.json(
        { ok: false, code: "return_lookup_failed", message: "مقدرناش نتأكد إن للمرتجع سجل — ماتغيّرش حاجة. جرّب تاني.", detail: existing.error.message },
        { status: 400 },
      );
    }
    if (!(existing.data ?? []).length) {
      const lines = await sb.from("landing_order_items").select("product_id,variant_id,name,qty").eq("order_id", orderId);
      const orderItems = (lines.error ? [] : (lines.data ?? [])) as Array<{ product_id: string | null; variant_id: string | null; name: string | null; qty: number | null }>;
      // المبلغ من الـpatch لو الحركة دي كتبته (تحصيل جديد)، وإلا اللي على الصف.
      const fromPatch = typeof patch.cod_collected === "number" ? patch.cod_collected : null;
      const onRow = typeof current.cod_collected === "number" && Number.isFinite(current.cod_collected) ? current.cod_collected : null;
      const collectedAmount = fromPatch ?? onRow;
      // المبلغ اللي اترد: المحصّل لو مسجّل، وإلا إجمالي الأوردر. الصف `requested` — طلب، مش فلوس.
      const opened = await sb
        .from("store_returns")
        .insert({
          workspace_id: current.workspace_id,
          order_id: orderId,
          reason: "other",
          note: "اتفتح من «تم الإرجاع» في صفحة الأوردر.",
          amount: collectedAmount ?? (typeof current.total === "number" ? Number(current.total) : null),
        })
        .select("id")
        .maybeSingle();
      const returnId = (opened.data as { id?: string } | null)?.id ?? null;
      if (opened.error || !returnId) {
        // الحالة لسه زي ما هي: الأوردر مش «رجع» طالما مفيش سجل يقول إيه اللي رجع.
        return NextResponse.json(
          {
            ok: false,
            code: "return_record_failed",
            message: "الحالة ماتغيّرتش: لازم مرتجع مسجّل للأوردر ده الأول — سجّله من صفحة المرتجعات (فيه السبب والكمية والمبلغ)، وبعدها الحالة هتتغيّر لوحدها.",
            ...(opened.error?.message ? { detail: opened.error.message } : {}),
          },
          { status: 400 },
        );
      }
      if (orderItems.length) {
        const written = await sb
          .from("store_return_items")
          .insert(orderItems.map((item) => ({
            return_id: returnId,
            product_id: item.product_id ?? null,
            variant_id: item.variant_id ?? null,
            title: String(item.name ?? "").trim() || "صنف من الأوردر",
            quantity: Math.max(1, Math.floor(Number(item.qty ?? 1))),
            // مفيش قطع بترجع للمخزن لوحدها: التاجر هو اللي بيقول القطعة سليمة ولا لأ.
            restock: false,
          })))
          .select("id");
        if (written.error || !(written.data ?? []).length) {
          // مرتجع بلا سطور = مرتجع مش عارف إيه اللي رجع. بنشيل الصف اللي لسه عملناه ونرفض الحركة.
          // السحب نفسه بيقرا الصف اللي رجع: `delete` بلا `select` بيقول «تم» وهو ممكن مايمسحش حاجة.
          const rolled = await sb.from("store_returns").delete().eq("id", returnId).select("id");
          if (rolled.error) console.error(`orders/status: return_rollback_failed: ${rolled.error.message} (${returnId})`);
          // المرتجع اتشال: لو كان هو اللي خلّى الحالة `refund_pending`، الفلوس رجعت «مدفوع» معاه.
          // من غير ده الصف بيفضل «مستني رد» على مرتجع مش موجود.
          if (!rolled.error && (rolled.data ?? []).length) {
            const remaining = await sb.from("store_returns").select("id,status,amount").eq("order_id", orderId);
            if (!remaining.error) {
              const back = paymentFromReturns({
                status: current.status,
                payment: current.payment_status,
                returns: (remaining.data ?? []) as Array<{ status?: string | null; amount?: number | string | null }>,
              });
              if (back) await sb.from("landing_orders").update({ payment_status: back }).eq("id", orderId).eq("payment_status", current.payment_status ?? "").select("id,payment_status");
            }
          }
          return NextResponse.json(
            {
              ok: false,
              code: "return_lines_failed",
              message: "الحالة ماتغيّرتش: اتفتح مرتجع بس سطوره ماتسجلتش، فاتشال. سجّل المرتجع من صفحة المرتجعات.",
              ...(written.error?.message ? { detail: written.error.message } : {}),
            },
            { status: 400 },
          );
        }
      }
    }
  }

  const writeRow = async (row: Record<string, unknown>) =>
    sb.from("landing_orders").update(row).eq("id", orderId).eq("status", current.status).select("id,status");
  let write = await writeRow(patch);
  if (write.error && /paid_at/i.test(write.error.message ?? "")) {
    const { paid_at: _missing, ...withoutStamp } = patch as Record<string, unknown> & { paid_at?: string | null };
    write = await writeRow(withoutStamp);
  }
  if (write.error) return NextResponse.json({ ok: false, code: "status_write_failed", message: humanWriteError(write.error) }, { status: 400 });

  if (!write.data || write.data.length === 0) {
    // صفر صف مش خطأ في PostgREST: إما RLS رفضت بصمت (سياسة `landing_orders_update` مالك بس)، وإما
    // الصف اتغيّر بين القراية والكتابة. الاتنين بيرجّعوا نفس الشكل، فالرسالة بتسمّي الاتنين — «اتغيّر
    // من مكان تاني» على رفض صلاحية بيبعت المستخدم يدوّر على سبب مش موجود.
    return NextResponse.json(
      {
        ok: false,
        code: "status_changed_elsewhere",
        message: "الكتابة ماتنفذتش: إما صلاحيتك في المساحة مابتسمحش بتعديل الأوردرات (التعديل لمالك المساحة)، وإما الأوردر اتغيّر بعد ما قريته — اقراه تاني وجرّب.",
      },
      { status: 409 },
    );
  }

  // The move goes into the parcel's trail as well as onto its row: the timeline on the order page is
  // built from these events, and a status with no event behind it is a status nobody can explain.
  if (target && current.workspace_id) {
    // صاحب الحركة بيتقرا قبل الحدث: الحدث اللي بلا صاحب بيخلي «مين غيّر الحالة؟» سؤال بلا إجابة.
    const moved = await sb.auth.getUser();
    const event = await sb.from("order_tracking_events").insert({
      workspace_id: current.workspace_id,
      order_id: orderId,
      created_by: moved.data.user?.id ?? null,
      actor_label: actorLabelOf(moved.data.user),
      status: target,
      // What the merchant typed about this move, if anything. A cancellation records its reason here,
      // so the trail says why the parcel stopped instead of only that it did.
      note:
        rollbackReason
          ? `رجوع لـ«تحت المراجعة»: ${rollbackReason}`
          : typeof body.note === "string" && body.note.trim()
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
        { ok: true, changed: 1, orderId, from: current.status, to: target, wrote: Object.keys(patch), tracking: false, trackingError: event.error ? humanWriteError(event.error) : "الحدث ماتسجّلش في سجل الشحنة" },
        { status: 200 },
      );
    }
  }

  // سجل تدقيق: «مين غيّر الحالة/التحصيل وامتى وقد إيه». `order_tracking_events` بيحكي للعميل،
  // والسجل ده بيحكي للمالك والمراجع. الكتابة مش شرط لنجاح الحركة، بس فشلها بيتسجل بصوت عالي.
  const who = await sb.auth.getUser();
  const audited = await sb.from("audit_log").insert(
    auditRow({
      action: patch.status ? "order.status" : askedClear ? "order.collected_cleared" : patch.cod_collected !== undefined ? "order.collected" : "order.payment",
      entity: "landing_order",
      entityId: orderId,
      before: { status: current.status, payment_status: current.payment_status, cod_collected: (current as { cod_collected?: number | null }).cod_collected ?? null },
      after: patch,
      actorId: who.data.user?.id ?? null,
      workspaceId: current.workspace_id,
    }),
  ).select("id");
  if (audited.error) console.error(`[orders/status] audit_not_written: ${audited.error.message}`);

  return NextResponse.json({
    ok: true,
    // عدد الصفوف اللي اتكتبت فعلًا — الشاشة بتحوّله جملة، وصفر بقى معناه كلام مش سكوت.
    changed: 1,
    orderId,
    from: current.status,
    to: target ?? undefined,
    paymentStatus: requestedPayment || undefined,
    codCollected: collected?.ok ? collected.amount : undefined,
    wrote: Object.keys(patch),
    tracking: Boolean(target),
  });
}
