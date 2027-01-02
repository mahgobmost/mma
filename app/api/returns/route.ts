// Returns: the list, the request, and one step forward.
//
// A return is a decision about money and stock, so every write here is made under the caller's own
// token: the database's policies decide who may create one and who may move it, and the restock that
// comes with «مستلم» happens inside `store_return_set_status` rather than here, so a page that forgets
// it cannot leave stock that never came back.
//
// Every refusal is named in Arabic. A merchant reading «الطلب ده مش موجود» knows what to do; a merchant
// reading `PGRST116` does not.
import { requireEditor } from "../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { humanWriteError } from "@/lib/ui/error-text";
import { stripQuantity } from "@/lib/cod/return-caps";
import { amountProblem, quantityProblem, refundRoom, soldLines, type RefundRoom } from "../../../lib/cod/return-caps";
import { roundMoney } from "@/lib/money/round";
import { callerOf } from "@/lib/api/workspace-guard";
import { resolveReportWorkspace } from "@/lib/api/report-workspace";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { returnDaysFrom, returnWindow } from "@/lib/returns/window";
import { paymentFromReturns } from "@/lib/orders/return-money";
import { uniqueLineFor, type SoldLine } from "@/lib/store/return-lines";

export const dynamic = "force-dynamic";

const STATUSES = ["requested", "approved", "received", "refunded"] as const;
const REASONS = ["defective", "damaged", "wrong_item", "not_as_described", "late", "changed_mind", "other"] as const;

type Status = (typeof STATUSES)[number];

type Line = { productId?: string | null; variantId?: string | null; orderItemId?: string | null; title?: string; quantity?: number; restock?: boolean };

/**
 * الحالة المالية للأوردر محسوبة من مرتجعاته، بعد أي حركة على المرتجع.
 *
 * العطل اللي بيمنعه: مرتجع `received` بمبلغ 260 على أوردر مدفوع، والكارت فضل «تم الدفع» ومفيش
 * `refund_pending` — الفلوس في الإيد والبضاعة على الرف ومحدش طالب بيها. القراية واحدة (المرتجعات)،
 * والقرار من `paymentFromReturns`، والكتابة بتتحقق بصف راجع: صفر صفوف = حد تاني سبقنا.
 */
async function settleOrderPayment(
  sb: SupabaseClient,
  returnId: string,
): Promise<{ orderId: string | null; payment: string | null; error: string | null }> {
  const own = await sb.from("store_returns").select("order_id").eq("id", returnId).maybeSingle();
  const orderId = (own.data as { order_id?: string | null } | null)?.order_id ?? null;
  if (own.error || !orderId) return { orderId, payment: null, error: own.error?.message ?? null };
  const [orderRead, returnsRead] = await Promise.all([
    sb.from("landing_orders").select("id,status,payment_status").eq("id", orderId).maybeSingle(),
    sb.from("store_returns").select("id,status,amount").eq("order_id", orderId),
  ]);
  if (orderRead.error || !orderRead.data) return { orderId, payment: null, error: orderRead.error?.message ?? null };
  if (returnsRead.error) return { orderId, payment: null, error: returnsRead.error.message };
  const order = orderRead.data as { status: string | null; payment_status: string | null };
  const next = paymentFromReturns({
    status: order.status,
    payment: order.payment_status,
    returns: (returnsRead.data ?? []) as Array<{ status?: string | null; amount?: number | string | null }>,
  });
  if (!next) return { orderId, payment: null, error: null };
  const written = await sb
    .from("landing_orders")
    .update({ payment_status: next })
    .eq("id", orderId)
    .eq("payment_status", order.payment_status ?? "")
    .select("id,payment_status");
  if (written.error) return { orderId, payment: null, error: written.error.message };
  const saved = (written.data ?? []) as Array<{ payment_status: string | null }>;
  return { orderId, payment: saved[0]?.payment_status ?? null, error: null };
}

function client(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function bearer(request: Request): string {
  const auth = request.headers.get("authorization") ?? "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
}


type RoomLookup = { ok: true; room: RefundRoom } | { ok: false; code: string; message: string };

/**
 * The money a return's order can still give back.
 *
 * Read through the return's own row rather than through anything the caller sends: that order id is
 * the one the database's policy already accepted. The return being refunded is left out of the
 * «already refunded» sum — its own amount is the number being decided right now.
 */
async function refundRoomFor(sb: ReturnType<typeof client>, returnId: string): Promise<RoomLookup> {
  const found = await sb.from("store_returns").select("id,order_id").eq("id", returnId).maybeSingle();
  if (found.error) return { ok: false, code: "return_read_failed", message: humanWriteError(found.error) };
  const ret = found.data as { id: string; order_id: string } | null;
  if (!ret) return { ok: false, code: "return_not_found", message: "المرتجع ده مش موجود." };

  const order = await sb.from("landing_orders").select("total,status,cod_collected").eq("id", ret.order_id).maybeSingle();
  if (order.error) return { ok: false, code: "order_read_failed", message: humanWriteError(order.error) };

  const others = await sb
    .from("store_returns")
    .select("id,amount")
    .eq("order_id", ret.order_id)
    .eq("status", "refunded")
    .neq("id", returnId);
  if (others.error) return { ok: false, code: "returns_read_failed", message: humanWriteError(others.error) };
  const refunded = ((others.data ?? []) as Array<{ amount: number | null }>).reduce(
    (total, row) => total + (typeof row.amount === "number" ? row.amount : 0),
    0,
  );

  const row = order.data as { total: number | null; status: string; cod_collected: number | null } | null;
  return { ok: true, room: refundRoom(row ?? { total: null, status: "", cod_collected: null }, refunded) };
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "السيرفر مش متظبّط." }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });

  const url = new URL(request.url);
  const status = (url.searchParams.get("status") ?? "").trim();
  const q = (url.searchParams.get("q") ?? "").trim();

  const sb = client(token);
  // المرتجعات لكل متجر: السياسة بتسمح للأعضاء يقراوا، والعضو في متجرين كان بيقرا مرتجعات الاتنين في
  // قايمة واحدة تحت اسم متجر واحد (اتقاس على اللايف: ٧ مرتجعات من مساحة تانية ظهرت جوه qa.store.complete).
  // المساحة بتتحل من نفس دالة التقارير، والفلتر في الاستعلام نفسه.
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const fallback = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
  const resolved = resolveReportWorkspace({
    asked: url.searchParams.get("workspace"),
    memberships: guard.caller.workspaceIds.map((workspaceId) => ({
      workspaceId,
      role: (guard.caller.editorWorkspaceIds ?? []).includes(workspaceId) ? "editor" : "viewer",
    })),
    fallbackId: fallback.id,
  });
  if (!resolved.ok) return NextResponse.json({ ok: false, code: resolved.code, message: resolved.message }, { status: resolved.status });
  const workspaceId = resolved.id;

  let query = sb
    .from("store_returns")
    .select(
      "id,order_id,status,reason,note,amount,requested_at,approved_at,received_at,refunded_at,created_at,landing_orders(order_no,name,phone,total,source),store_return_items(id,title,quantity,restock,product_id,variant_id)",
    )
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (status && STATUSES.includes(status as Status)) query = query.eq("status", status);
  // The search runs on the order the return belongs to: the merchant is holding a phone, not an id. The
  // matching orders are found first and the returns are narrowed to them, so the search is still the
  // database's own and not a filter over whatever happened to load.
  if (q) {
    const matched = await sb.from("landing_orders").select("id").eq("workspace_id", workspaceId).or(`phone.ilike.%${q}%,name.ilike.%${q}%`).limit(200);
    if (matched.error) return NextResponse.json({ ok: false, code: "order_search_failed", message: humanWriteError(matched.error) }, { status: 400 });
    const ids = ((matched.data ?? []) as Array<{ id: string }>).map((row) => row.id);
    if (ids.length === 0) return NextResponse.json({ ok: true, returns: [] });
    query = query.in("order_id", ids);
  }

  const read = await query;
  if (read.error) {
    return NextResponse.json({ ok: false, code: "returns_read_failed", message: humanWriteError(read.error) }, { status: 400 });
  }
  return NextResponse.json({ ok: true, returns: read.data ?? [] });
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "السيرفر مش متظبّط." }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: {
    action?: string;
    id?: string;
    status?: string;
    orderId?: string;
    reason?: string;
    note?: string;
    amount?: number | null;
    items?: Line[];
    /** A merchant accepting a return the window already closed. Said in the request, never assumed. */
    override?: boolean;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }

  const sb = client(token);
  const action = String(body.action ?? "").trim();

  // المرتجعات فلوس: العضو المشاهد بيقرا، ومابيرجّعش فلوس ولا يغيّر حالة. المتجر بيتحل من المرتجع
  // (أو من الأوردر في طلب الإنشاء)، والفحص قبل أي كتابة.
  {
    const returnId = String(body.id ?? "").trim();
    const orderId = String(body.orderId ?? "").trim();
    let workspace = "";
    if (returnId) {
      const own = await sb.from("store_returns").select("order_id").eq("id", returnId).maybeSingle();
      const ownerOrder = String((own.data as { order_id?: string } | null)?.order_id ?? "");
      if (ownerOrder) {
        const order = await sb.from("landing_orders").select("workspace_id").eq("id", ownerOrder).maybeSingle();
        workspace = String((order.data as { workspace_id?: string } | null)?.workspace_id ?? "");
      }
    } else if (orderId) {
      const order = await sb.from("landing_orders").select("workspace_id").eq("id", orderId).maybeSingle();
      workspace = String((order.data as { workspace_id?: string } | null)?.workspace_id ?? "");
    }
    if (workspace) {
      const allowed = await requireEditor(request, workspace);
      if (!allowed.ok) return allowed.response;
    }
  }

  if (action === "status") {
    const id = String(body.id ?? "").trim();
    const next = String(body.status ?? "").trim();
    if (!id) return NextResponse.json({ ok: false, code: "missing_return", message: "محتاج رقم المرتجع." }, { status: 400 });
    if (!STATUSES.includes(next as Status)) {
      return NextResponse.json({ ok: false, code: "unknown_status", message: `حالة «${next}» مش معروفة.` }, { status: 400 });
    }
    // A refund is a number that left the shop. The status used to move to `refunded` with `amount` null,
    // which left six rows claiming money went back with no money named. The amount is required here, and
    // it is written after the status moves — never as a zero standing in for "not decided".
    const refund = typeof body.amount === "number" && Number.isFinite(body.amount) ? roundMoney(body.amount) : null;
    if (next === "refunded" && (refund === null || refund <= 0)) {
      return NextResponse.json({ ok: false, code: "amount_required", message: "اكتب المبلغ اللي اترد فعلًا — صفر مش رد مبلغ." }, { status: 400 });
    }

    // The same ceiling the create path applies: a refund is capped by the money the order took, less
    // what other returns already gave back. Without this, the cap on the create form would be one
    // request away from being bypassed by refunding a return that was created with no amount.
    // The cap is asked for **every** move to `refunded`, not only when the request carries an amount.
    // A return created with 399 could be moved to `refunded` with no amount in the body, and the check
    // was skipped entirely: an order that is still `new`, whose cash never came in, ended up with money
    // refunded against it — measured on order #25. The amount in the body is only an override; the row's
    // own amount is what the money is.
    let askedRefund: number | null = refund;
    if (next === "refunded") {
      if (askedRefund === null) {
        const own = await sb.from("store_returns").select("amount").eq("id", id).maybeSingle();
        if (own.error) {
          return NextResponse.json({ ok: false, code: "return_read_failed", message: humanWriteError(own.error, "مقدرناش نقرا المرتجع — جرّب تاني.") }, { status: 400 });
        }
        const stored = (own.data as { amount: number | string | null } | null)?.amount ?? null;
        askedRefund = stored === null ? null : Number(stored);
      }
      if (askedRefund === null || !Number.isFinite(askedRefund) || askedRefund <= 0) {
        return NextResponse.json(
          { ok: false, code: "missing_amount", message: "المرتجع ده مالوش مبلغ — اكتب المبلغ اللي اترد فعلًا قبل ما تسجّل رد المبلغ. صفر مش رد مبلغ." },
          { status: 400 },
        );
      }
      const lookup = await refundRoomFor(sb, id);
      if (!lookup.ok) return NextResponse.json({ ok: false, code: lookup.code, message: lookup.message }, { status: 400 });
      const problem = amountProblem(askedRefund, lookup.room);
      if (problem) return NextResponse.json({ ok: false, code: problem.code, message: problem.message }, { status: 400 });
    }

    // The amount goes on the row *before* the status moves, and the reason is a database guard, not taste:
    // `store_returns` refuses `-> refunded` while `amount` is null (`refund_amount_required`), so writing it
    // afterwards — which is what this route did — meant the refund was rejected every time the return had
    // been created without an amount. Measured: return created with 399 refunded fine, return created with
    // null failed 400 twice, and the order stayed «تم الدفع» with the goods already back on the shelf.
    let previousAmount: number | null = null;
    if (next === "refunded" && refund !== null) {
      const before = await sb.from("store_returns").select("amount").eq("id", id).maybeSingle();
      if (before.error) {
        return NextResponse.json({ ok: false, code: "return_read_failed", message: humanWriteError(before.error, "مقدرناش نقرا المرتجع — جرّب تاني.") }, { status: 400 });
      }
      previousAmount = (before.data as { amount: number | string | null } | null)?.amount == null ? null : Number((before.data as { amount: number | string }).amount);
      // `.select()` is the difference between "the write was accepted" and "a row changed": a policy that
      // refuses answers with no error and no rows.
      const pre = await sb.from("store_returns").update({ amount: refund }).eq("id", id).select("id,amount");
      if (pre.error || !pre.data || pre.data.length === 0) {
        return NextResponse.json(
          { ok: false, code: "amount_not_saved", message: "المبلغ ماتحفظش على المرتجع — مش من حقك تعدّله، أو المرتجع مش موجود." },
          { status: 400 },
        );
      }
    }

    const done = await sb.rpc("store_return_set_status", { p_return: id, p_status: next });
    if (done.error) {
      // The amount is already on the row; put it back so a refused move leaves the return exactly as it was.
      if (next === "refunded" && refund !== null) await sb.from("store_returns").update({ amount: previousAmount }).eq("id", id).select("id,amount");
      const raw = done.error as { message?: string; hint?: string; details?: string; code?: string };
      const text = String(raw.message ?? "");
      const hint = String(raw.hint ?? "").trim();
      // `refund_exceeds_cap` (0327) بيقول في الـhint بالظبط المتاح والمطلوب. الرسالة العامة كانت بتخفي
      // السبب، والمرتجع يفضل عالق ومستحيل يتقفل واللي بيصلّح يخمّن.
      const message = text.includes("refund_exceeds_cap")
        ? hint || "مش هنقدر نسجّل رد المبلغ: الأوردر ده معندهوش كاش داخل يسدّ المبلغ. سجّل التحصيل الأول."
        : text.includes("refund_amount_required") || text.includes("store_returns_refunded_needs_amount")
          ? "مردود من غير مبلغ مرفوض — اكتب المبلغ اللي اترد فعلًا."
          : text.includes("status_goes_forward_only")
            ? "المرتجع مينفعش يرجع لخطوة ورا."
            : text.includes("not_allowed")
              ? "مش من حقك تحرّك المرتجع ده."
              : text.includes("return_not_found")
                ? "المرتجع ده مش موجود."
                : humanWriteError(done.error);
      return NextResponse.json(
        {
          ok: false,
          code: "return_status_failed",
          message,
          // نص القاعدة الخام + الـhint: الشاشة بتعرض العربي، واللي بيصلّح بيلاقي السبب.
          ...(text ? { detail: text } : {}),
          ...(hint ? { hint } : {}),
        },
        { status: 400 },
      );
    }
    // **بعد** ما الحالة اتغيّرت: `order_mark_returned(p_order)` بتاخد رقم المرتجع في باراميتر اسمه
    // `p_order` (الاسم القديم، عشان الاستبدال على الحي يبقى سلس) وتقرا حالة المرتجع بنفسها وتحسب الاكتمال بعد
    // التغيير. النداء قبل التغيير كان بيعدّ المرتجعات بحالتها القديمة، فالأوردر مايتعلّمش أبدًا.
    // وإعادة المخزون حصلت جوه `store_return_set_status` فوق — في نفس المعاملة.
    if (next === "received" || next === "refunded") {
      const marked = await sb.rpc("order_mark_returned", { p_order: id });
      // الدالة لسه مش على القاعدة (أو رفضت): بنسجل بصوت عالي ومابنكدبش على الشاشة. الحالة اتغيّرت
      // فعلًا، واللي بيصلّح بيلاقي السبب في اللوج بدل ما يفتكر إن الأوردر اتعلّم مرتجع.
      if (marked.error) {
        console.error("returns: order_mark_returned failed — the order does not know it came back", marked.error.message, { return: id, status: next });
      }
    }
    if (next === "refunded" && refund !== null) {
      // Read back rather than write again: the number is on the row, and «اتسجل» has to be the database's
      // answer, not the route's intention.
      const saved = await sb.from("store_returns").select("id,amount").eq("id", id).maybeSingle();
      const stored = saved.error ? null : (saved.data as { amount: number | string | null } | null);
      if (stored === null || stored.amount === null || Number(stored.amount) !== refund) {
        return NextResponse.json(
          { ok: false, code: "amount_not_saved", message: "الحالة اتسجلت بس المبلغ مش على المرتجع — راجع المبلغ قبل ما تقول للعميل إنه اترد." },
          { status: 400 },
        );
      }
    }
    // الفلوس بتتحرك مع المرتجع، مش مع الأوردر بس: مرتجع مفتوح بمبلغ = «في انتظار الاسترداد»، وآخر
    // مرتجع مفتوح بيتقفل أو يتشال = رجوع لـ«مدفوع» (لو الأوردر نفسه مش في حالة إرجاع).
    const settled = await settleOrderPayment(sb, id);

    // هل الكميات رجعت فعلًا؟ المنتج اللي رصيده `null` (غير متتبَّع) مابيتغيّرش في الكتالوج، والرسالة
    // اللي بتقول «رجعت الكميات» على منتج غير متتبَّع رسالة بتكدب على شاشة. بنقرا الأرصدة قبل ما نقول.
    let restockTracked: boolean | null = null;
    if (next === "received") {
      const items = await sb.from("store_return_items").select("product_id,variant_id,quantity,restock").eq("return_id", id);
      if (!items.error) {
        const lines = ((items.data ?? []) as Array<{ product_id: string | null; variant_id: string | null; quantity: number | null; restock: boolean | null }>)
          .filter((line) => line.restock !== false && Number(line.quantity ?? 0) > 0);
        if (lines.length === 0) restockTracked = false;
        else {
          const variantIds = lines.map((line) => line.variant_id).filter((value): value is string => Boolean(value));
          const productIds = lines.map((line) => line.product_id).filter((value): value is string => Boolean(value));
          const [variantStock, productStock] = await Promise.all([
            variantIds.length ? sb.from("store_variants").select("id,stock").in("id", variantIds) : Promise.resolve({ data: [], error: null }),
            productIds.length ? sb.from("store_products").select("id,stock").in("id", productIds) : Promise.resolve({ data: [], error: null }),
          ]);
          const tracked = [
            ...((variantStock.data ?? []) as Array<{ stock: number | null }>),
            ...((productStock.data ?? []) as Array<{ stock: number | null }>),
          ].some((row) => typeof row.stock === "number");
          // قراية فشلت = مش عارفين، والرسالة بتقول «اتسجل» بس من غير وعد بالكميات.
          restockTracked = variantStock.error || productStock.error ? null : tracked;
        }
      }
    }
    return NextResponse.json({
      ok: true,
      return: done.data,
      ...(next === "refunded" ? { amount: refund } : {}),
      ...(next === "received" ? { restockTracked } : {}),
      ...(settled.payment ? { paymentStatus: settled.payment } : {}),
      // المرتجع اتحرّك فعلًا، بس حالة الدفع ماتغيّرتش: الشاشة لازم تقول ده بدل ما تسكت.
      ...(settled.error
        ? { paymentWarning: "المرتجع اتسجل، بس حالة الدفع ماتغيّرتش — راجع الأوردر قبل ما تقول للعميل إن الفلوس مستنية." }
        : {}),
    });
  }

  if (action !== "create") {
    return NextResponse.json({ ok: false, code: "bad_action", message: "مش فاهم الطلب." }, { status: 400 });
  }

  const orderId = String(body.orderId ?? "").trim();
  if (!orderId) return NextResponse.json({ ok: false, code: "missing_order", message: "اختار الأوردر اللي راجع." }, { status: 400 });
  const reason = String(body.reason ?? "other").trim();
  if (!REASONS.includes(reason as (typeof REASONS)[number])) {
    return NextResponse.json({ ok: false, code: "unknown_reason", message: "سبب الإرجاع مش معروف." }, { status: 400 });
  }
  const items = (body.items ?? []).filter((line) => Number(line.quantity ?? 0) > 0 && String(line.title ?? "").trim());
  // سقف على بنود المرتجع: النداء بيعدّي على البنود واحد واحد (وتحقق كل بند بيقرا القاعدة)، فطلب
  // فيه ٥٠٠ بند بيبقى ٥٠٠ قراية في طلب واحد. المتجر بيبيع بالسلة، والسلة مش ألف بند.
  if (items.length > 50) {
    return NextResponse.json({ ok: false, code: "too_many_items", message: "المرتجع أكتر من ٥٠ بند — قسّمه على مرتجعين." }, { status: 400 });
  }
  if (items.length === 0) {
    return NextResponse.json({ ok: false, code: "no_items", message: "المرتجع محتاج صنف واحد على الأقل بكمية — من غير صنف مفيش حاجة تترجع ولا مبلغ يتحسب." }, { status: 400 });
  }

  // The order is read first: a return belongs to the order's own workspace, and the database's policy
  // reads that from the row rather than from anything the caller sends. The same row is what the money
  // and the units are capped from — it is the only place that knows what was sold and what was taken.
  const order = await sb
    .from("landing_orders")
    .select("id,workspace_id,total,status,cod_collected,product_id,variant_id,quantity,delivered_at")
    .eq("id", orderId)
    .maybeSingle();
  if (order.error) return NextResponse.json({ ok: false, code: "order_read_failed", message: humanWriteError(order.error) }, { status: 400 });
  const row = order.data as {
    id: string;
    workspace_id: string | null;
    total: number | null;
    status: string;
    cod_collected: number | null;
    product_id: string | null;
    variant_id: string | null;
    quantity: number | null;
    delivered_at: string | null;
  } | null;
  if (!row?.workspace_id) return NextResponse.json({ ok: false, code: "order_not_found", message: "الأوردر ده مش موجود." }, { status: 404 });

  // The window the shop promised on its page. Read from the store's own options, applied to this
  // order's own delivery time — and never assumed: an order with no delivery time is not late, and a
  // shop that sets zero days is saying it takes no returns rather than that every return is late.
  const store = await sb.from("landing_pages").select("body").eq("workspace_id", row.workspace_id).limit(1).maybeSingle();
  const window = returnWindow({
    deliveredAt: row.delivered_at,
    now: new Date(),
    days: returnDaysFrom((store.data as { body?: unknown } | null)?.body),
  });
  if (!window.ok && body.override !== true) {
    return NextResponse.json({ ok: false, code: "outside_return_window", message: window.message }, { status: 409 });
  }

  // What this order already gave back, in money and in units, so two partial returns cannot add up to
  // more than the order itself.
  const earlier = await sb.from("store_returns").select("id,amount,status").eq("order_id", row.id);
  if (earlier.error) return NextResponse.json({ ok: false, code: "returns_read_failed", message: humanWriteError(earlier.error) }, { status: 400 });
  const earlierRows = (earlier.data ?? []) as Array<{ id: string; amount: number | null; status: string }>;
  const earlierIds = earlierRows.map((found) => found.id);
  const [earlierItems, itemRows] = await Promise.all([
    earlierIds.length
      ? sb.from("store_return_items").select("return_id,product_id,variant_id,quantity").in("return_id", earlierIds)
      : Promise.resolve({ data: [] as Array<{ product_id: string | null; variant_id: string | null; quantity: number }>, error: null }),
    // A database older than the line table answers with an error here; the order's own columns are
    // then the only record of what it sold, and `soldLines` falls back to them.
    sb.from("landing_order_items").select("id,product_id,variant_id,qty,name,unit_price").eq("order_id", row.id),
  ]);
  if (earlierItems.error) return NextResponse.json({ ok: false, code: "return_items_read_failed", message: humanWriteError(earlierItems.error) }, { status: 400 });

  const refundedSoFar = earlierRows
    .filter((found) => found.status === "refunded")
    .reduce((total, found) => total + (typeof found.amount === "number" ? found.amount : 0), 0);
  const room = refundRoom({ total: row.total, cod_collected: row.cod_collected, status: row.status }, refundedSoFar);

  // The amount, when the desk typed one. A return is often partial, so an amount stays optional — but a
  // number that is there is checked against the money the order actually took.
  let amount: number | null = null;
  if (body.amount !== null && body.amount !== undefined) {
    const asked = typeof body.amount === "number" && Number.isFinite(body.amount) ? roundMoney(body.amount) : Number.NaN;
    const problem = amountProblem(asked, room);
    if (problem) return NextResponse.json({ ok: false, code: problem.code, message: problem.message }, { status: 400 });
    amount = asked;
  }

  // A database older than the line table still takes a return, on the order's own columns. The
  // fallback is written to the log so a quantity cap that looks wrong later can be traced to it.
  if (itemRows.error) {
    console.warn("returns: order line table unreadable, falling back to the order's own columns", itemRows.error.message, { order: row.id });
  }
  const sold = soldLines(
    (itemRows.error ? [] : (itemRows.data ?? [])) as Array<{ product_id: string | null; variant_id: string | null; qty: number }>,
    row,
  );
  const units = items.map((line) => ({
    productId: line.productId || null,
    variantId: line.variantId || null,
    title: line.title,
    quantity: Math.max(1, Math.floor(Number(line.quantity ?? 1))),
  }));
  const overUnits = quantityProblem({
    lines: units,
    sold,
    alreadyReturned: (earlierItems.data ?? []).map((item) => ({
      productId: item.product_id,
      variantId: item.variant_id,
      quantity: item.quantity,
    })),
  });
  if (overUnits) return NextResponse.json({ ok: false, code: overUnits.code, message: overUnits.message }, { status: 400 });

  const created = await sb
    .from("store_returns")
    .insert({
      workspace_id: row.workspace_id,
      order_id: row.id,
      reason,
      note: body.note?.trim() || null,
      amount,
    })
    .select("id")
    .single();
  if (created.error || !created.data) {
    // قيد التكرار بيطلع نص قاعدة بيانات إنجليزي على شاشة عربية. الجملة بتقول اللي حصل واللي بعده.
    const raw = created.error?.message ?? "";
    const duplicate = /duplicate key|unique constraint|23505/i.test(raw);
    return NextResponse.json(
      {
        ok: false,
        code: duplicate ? "return_already_open" : "return_create_failed",
        message: duplicate
          ? "فيه مرتجع مفتوح لنفس الأوردر والصنف — كمّله من القايمة بدل ما تسجّل واحد تاني."
          : humanWriteError(created.error, "المرتجع ماتسجلش — جرّب تاني."),
      },
      { status: 400 },
    );
  }

  const returnId = (created.data as { id: string }).id;
  // بند المرتجع لازم يسند على بند أوردر: الكمية المباعة من البند نفسه، والفلوس على سعره هو.
  // لو الأوردر فيه أكتر من بند مطابق، الرفض برسالة «اختار البند» — مش صف بلا بند.
  const soldLinesForReturn: SoldLine[] = ((itemRows.data ?? []) as Array<{ id?: string; product_id: string | null; variant_id: string | null; qty: number | null; name: string | null; unit_price: number | null }>)
    .map((line) => ({
      id: String(line.id ?? ""),
      name: line.name ?? null,
      product_id: line.product_id ?? null,
      variant_id: line.variant_id ?? null,
      qty: Number(line.qty ?? 0),
      unit_price: line.unit_price ?? null,
    }))
    .filter((line) => line.id);
  // كل البنود بتتفحص **قبل** أي كتابة أو حذف: النداء اللي بيفشل على بند غلط بيمسح المرتجع، والحذف
  // جوه حلقة = نداء شبكة لكل بند. الفحص كله في الذاكرة، والقرار واحد في الآخر.
  const lineIds: string[] = [];
  let rejected: { status: number; code: string; message: string } | null = null;
  for (const line of items) {
    const wanted = String(line.orderItemId ?? "").trim();
    if (wanted) {
      if (!soldLinesForReturn.some((candidate) => candidate.id === wanted)) {
        rejected = { status: 400, code: "line_not_in_order", message: "البند المختار مش من بنود الأوردر ده." };
        break;
      }
      lineIds.push(wanted);
      continue;
    }
    if (soldLinesForReturn.length === 0) {
      rejected = { status: 409, code: "order_has_no_lines", message: "الأوردر ده مالوش بنود مسجّلة — مينفعش نعرف البند اللي رجع." };
      break;
    }
    const found = uniqueLineFor(soldLinesForReturn, line.productId || null, line.variantId || null);
    if (!found) {
      rejected = { status: 409, code: "ambiguous_line", message: "الأوردر فيه أكتر من بند بنفس المنتج — اختار البند اللي رجع بالظبط." };
      break;
    }
    lineIds.push(found.id);
  }
  if (rejected) {
    await sb.from("store_returns").delete().eq("id", returnId).select("id");
    return NextResponse.json({ ok: false, code: rejected.code, message: rejected.message }, { status: rejected.status });
  }

  const lines = await sb.from("store_return_items").insert(
    items.map((line, index) => ({
      return_id: returnId,
      // البند المباع اللي المرتجع بيسند عليه — إجباري للجديد.
      order_item_id: lineIds[index] ?? null,
      product_id: line.productId || null,
      variant_id: line.variantId || null,
      // The title without the «× 2» the order text carries: a return line that says «سيرم × 2» in a
      // column that already has `quantity` reads as four pieces, and the merchant counts by the words.
      title: stripQuantity(String(line.title ?? "")) || String(line.title ?? "").trim(),
      quantity: Math.max(1, Math.floor(Number(line.quantity ?? 1))),
      // Stock only comes back when the caller says so: a broken piece does not go on the shelf, and a
      // missing flag used to mean «yes» and quietly inflate the count.
      restock: line.restock === true,
    })),
  )
    // Read back: a refused insert answers with no error and no row, and a return with no lines is a row
    // that claims stock came back and cannot say what.
    .select("id");
  const wroteLines = ((lines.data ?? []) as unknown[]).length;
  if (lines.error || wroteLines !== items.length) {
    // The header row is removed rather than left behind: a return that cannot say what came back is a
    // return the merchant will reconcile by hand. The delete is read back too, for the same reason.
    const removed = await sb.from("store_returns").delete().eq("id", returnId).select("id");
    if (removed.error || !((removed.data ?? []) as unknown[]).length) {
      console.error("returns: return row left behind after its lines failed", { returnId, wroteLines, wanted: items.length });
    }
    return NextResponse.json(
      {
        ok: false,
        code: "return_items_failed",
        message: lines.error
          ? humanWriteError(lines.error)
          : `المرتجع ماتسجلش: ${wroteLines} من ${items.length} سطر وصلوا.`,
      },
      { status: 400 },
    );
  }

  return NextResponse.json({ ok: true, id: returnId });
}
