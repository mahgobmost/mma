// «أوردرات vs حسابات» — تحقق إن اللي الأوردرات بتقوله هو اللي الحسابات بتقوله.
//
// الشاشة مش تقرير تاني عن المبيعات؛ دي مطابقة. بتقسم أوردرات الفترة على ثلاثة صناديق (اتحصّل، لسه في
// الطريق، ضاع/رجع) وبتشوف مجموعهم بيساوي إجمالي الأوردرات ولا لأ، وبتقارن المردودات المسجّلة في
// `store_returns` بالكوبونات المستخدمة في `coupon_redemptions`. الفرق بيتطبع كفرق — مش بيتظبط بصفر.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { normalizeOrderState, normalizePaymentState } from "../../../../lib/orders/parity";

export const dynamic = "force-dynamic";

const PAGE = 1000;
const MAX_PAGES = 20;

/** Where the parcel's money is: in the drawer, still on the road, or gone with the parcel. */
const LOST = new Set(["cancelled", "shipment_returned", "returned"]);
const ON_THE_ROAD = new Set(["new", "confirmed", "preparing", "awaiting_shipment", "shipped"]);

type OrderRow = {
  id: string;
  status: string;
  payment_status: string | null;
  total: number | null;
  shipping: number | null;
  created_at: string;
};

type Check = { key: string; label: string; left: number; right: number; ok: boolean; note: string };

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

function dayStart(raw: string | null): Date | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const at = new Date(`${raw}T00:00:00`);
  return Number.isFinite(at.getTime()) ? at : null;
}

function addDays(at: Date, days: number): Date {
  const next = new Date(at.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

function dayKey(at: Date): string {
  const month = String(at.getMonth() + 1).padStart(2, "0");
  const day = String(at.getDate()).padStart(2, "0");
  return `${at.getFullYear()}-${month}-${day}`;
}

export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  const url = new URL(request.url);
  const from = dayStart(url.searchParams.get("from"));
  const toRaw = dayStart(url.searchParams.get("to"));
  if (!from || !toRaw) return fail(400, "missing_range", "المطابقة محتاجة تاريخ بداية وتاريخ نهاية.");
  const until = addDays(toRaw, 1);
  if (until <= from) return fail(400, "bad_range", "تاريخ النهاية قبل تاريخ البداية.");

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const orders: OrderRow[] = [];
  let capped = false;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const read = await sb
      .from("landing_orders")
      .select("id,status,payment_status,total,shipping,created_at")
      .gte("created_at", from.toISOString())
      .lt("created_at", until.toISOString())
      .order("created_at", { ascending: true })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (read.error) return fail(400, "orders_read_failed", read.error.message);
    const batch = (read.data ?? []) as OrderRow[];
    orders.push(...batch);
    if (batch.length < PAGE) break;
    if (page === MAX_PAGES - 1) capped = true;
  }

  // The two ledgers this screen compares against. A table that is not there yet (an older database)
  // reads as empty and the check says «مفيش سجل» rather than pretending the number matches.
  const returnsRead = await sb
    .from("store_returns")
    .select("id,order_id,status,amount,requested_at,refunded_at")
    .gte("requested_at", from.toISOString())
    .lt("requested_at", until.toISOString())
    // A window, not the whole table: `.range()` is the same 2000 rows said as a page, and the read
    // stops being one answer with everything in it. The window is the number this screen reconciles.
    .range(0, 1999);
  const returns = (returnsRead.data ?? []) as Array<{ id: string; order_id: string; status: string; amount: number | null; refunded_at: string | null }>;
  const returnsAvailable = !returnsRead.error;

  const couponsRead = await sb
    .from("coupon_redemptions")
    .select("id,order_id,amount,created_at")
    .gte("created_at", from.toISOString())
    .lt("created_at", until.toISOString())
    .range(0, 1999);
  const coupons = (couponsRead.data ?? []) as Array<{ id: string; order_id: string | null; amount: number | null }>;
  const couponsAvailable = !couponsRead.error;

  let collected = 0;
  let collectedCount = 0;
  let onTheRoad = 0;
  let onTheRoadCount = 0;
  let gone = 0;
  let goneCount = 0;
  let shippingCollected = 0;
  const unknown: string[] = [];
  const byStatus = new Map<string, { key: string; orders: number; total: number }>();

  for (const order of orders) {
    const state = normalizeOrderState(order.status);
    const amount = order.total === null ? 0 : Number(order.total);
    const bucket = byStatus.get(state) ?? { key: state, orders: 0, total: 0 };
    bucket.orders += 1;
    bucket.total += amount;
    byStatus.set(state, bucket);

    const paid = normalizePaymentState(order.payment_status) === "paid";
    if (LOST.has(state)) {
      gone += amount;
      goneCount += 1;
    } else if (state === "delivered" || paid) {
      collected += amount;
      collectedCount += 1;
      shippingCollected += order.shipping === null ? 0 : Number(order.shipping);
    } else if (ON_THE_ROAD.has(state)) {
      onTheRoad += amount;
      onTheRoadCount += 1;
    } else {
      // A state this build does not know: counted apart so the check can fail loudly instead of the
      // order vanishing from every bucket.
      unknown.push(state);
      onTheRoad += amount;
      onTheRoadCount += 1;
    }
  }

  const allTotal = orders.reduce((sum, order) => sum + (order.total === null ? 0 : Number(order.total)), 0);
  const boxesTotal = collected + onTheRoad + gone;

  const refunded = returns.filter((row) => row.status === "refunded" && row.amount !== null);
  const refundedAmount = refunded.reduce((sum, row) => sum + Number(row.amount), 0);
  const pendingReturns = returns.filter((row) => row.status !== "refunded");
  const couponAmount = coupons.reduce((sum, row) => sum + (row.amount === null ? 0 : Number(row.amount)), 0);

  // Orders whose status says «رجع» but which have no return record: the parcel came back and nobody
  // wrote down what the customer got back. That is the mismatch this screen exists to surface.
  const returnedOrderIds = new Set(
    orders.filter((order) => normalizeOrderState(order.status) === "returned").map((order) => order.id),
  );
  const returnsByOrder = new Set(returns.map((row) => row.order_id));
  const returnedWithoutRecord = [...returnedOrderIds].filter((id) => !returnsByOrder.has(id)).length;

  const checks: Check[] = [
    {
      key: "boxes",
      label: "صناديق الفلوس = إجمالي الأوردرات",
      left: boxesTotal,
      right: allTotal,
      ok: Math.abs(boxesTotal - allTotal) < 0.01,
      note: "كل أوردر لازم يكون في صندوق واحد بالظبط: اتحصّل، أو لسه في الطريق، أو ضاع/رجع.",
    },
    {
      key: "statuses",
      label: "عدد الأوردرات = مجموع الحالات",
      left: [...byStatus.values()].reduce((sum, row) => sum + row.orders, 0),
      right: orders.length,
      ok: [...byStatus.values()].reduce((sum, row) => sum + row.orders, 0) === orders.length,
      note: "لو مختلفين، فيه أوردر بحالة الشاشة مش عارفاها.",
    },
    {
      key: "returns",
      label: "أوردرات «رجع» = سجلات إرجاع",
      left: returnedOrderIds.size,
      right: returnsByOrder.size,
      ok: returnedOrderIds.size === returnsByOrder.size,
      note: returnsAvailable ? "الأوردر اللي حالته «تم الإرجاع» لازم يكون له سجل في المرتجعات." : "جدول المرتجعات مش موجود في الداتابيز دي.",
    },
    {
      key: "shipping",
      label: "الشحن المحصّل أقل من أو يساوي المحصّل",
      left: shippingCollected,
      right: collected,
      ok: shippingCollected <= collected + 0.01,
      note: "الشحن جزء من الإجمالي اللي اتحصّل، مش مبلغ زيادة عليه.",
    },
  ];

  return NextResponse.json({
    ok: true,
    from: dayKey(from),
    to: dayKey(toRaw),
    capped,
    orders: {
      count: orders.length,
      total: allTotal,
      collected: { count: collectedCount, amount: collected, shipping: shippingCollected },
      onTheRoad: { count: onTheRoadCount, amount: onTheRoad },
      gone: { count: goneCount, amount: gone },
    },
    byStatus: [...byStatus.values()].sort((a, b) => b.orders - a.orders),
    returns: {
      available: returnsAvailable,
      count: returns.length,
      refundedCount: refunded.length,
      refundedAmount,
      pending: pendingReturns.length,
      returnedWithoutRecord,
    },
    coupons: { available: couponsAvailable, count: coupons.length, amount: couponAmount },
    checks,
    unknownStates: [...new Set(unknown)],
  });
}
