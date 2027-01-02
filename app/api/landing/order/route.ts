// The order form's endpoint. A form that looks like it works and stores nothing is worse than no
// form, so this writes the order and says plainly when it could not.
//
// The money is not the browser's to decide. `total` is computed here, from the price the published
// page itself lists and the delivery rate the merchant set for that governorate. A number the server
// cannot derive is refused with a reason — an order is never stored with an invented total.
import { NextResponse } from "next/server";
import { rateRefusal } from "../../../../lib/store/no-rate-is-two-different-things";
import { liveRatesWithSource } from "@/lib/orders/shipping";
import { parseMoney, parseScrapedMoney } from "@/lib/store/price";
import { isConfigured } from "../../../../lib/config";
import { publicReader, publicWriter } from "../../../../lib/landing/public-reader";
import { recordedRate } from "../../../../lib/orders/shipping";
import { pushNote } from "../../../../lib/push/dispatch";
import { isEgyptMobile, normalizePhone } from "@/lib/orders/phone";
import { couponCheck, normalizeCode, type CouponRow } from "@/lib/store/coupons";
import { couponCodeSpellings } from "@/lib/coupons/code";
import { lineTotal, shippingRules } from "@/lib/store/slice";
import { humanWriteError } from "@/lib/ui/error-text";
import { placeFailure, placedNumber, type PlaceAnswer } from "../../../../lib/orders/place";
import { callOrderPlace } from "../../../../lib/orders/place-call";
import { idempotencyGate } from "../../../../lib/orders/idempotency-gate";
import { termsProblem, termsRequired } from "@/lib/store/terms";
import { qtyLimitsFrom, qtyProblem } from "@/lib/store/qty-limits";

export const dynamic = "force-dynamic";

type PageFacts = { price?: number; bundles?: Array<{ price?: number }> };
type PageOptions = { shipping?: Record<string, number>; shippingRules?: unknown; requireTerms?: boolean; minQty?: number; maxQty?: number };

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const name = String(body.name ?? "").trim();
  // One shape for every path: the limit, the coupon rule and the lookup all compare this string.
  const phone = normalizePhone(body.phone);
  const governorate = String(body.governorate ?? "").trim();
  const address = String(body.address ?? "").trim();
  const bundle = String(body.bundle ?? "").trim();
  const landingId = String(body.landingId ?? "").trim();
  // The id the row will carry, decided here: the response has to name the order that was written, not
  // echo an id the browser chose and hope it is the same one.
  const postedId = String(body.orderId ?? "").trim();
  const orderId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(postedId) ? postedId : crypto.randomUUID();
  // The customer's own note; optional, and kept only as text.
  const notes = String(body.notes ?? "").trim().slice(0, 500);
  const quantityRaw = parseMoney(body.quantity ?? 1) ?? NaN;
  // A quantity the shop cannot sell is refused, not quietly rewritten. The form used to turn 150 into 1
  // and store it: the customer was shown 104,930 on the page and the order said one piece, and neither
  // side could tell which number was real.
  if (!Number.isFinite(quantityRaw) || !Number.isInteger(quantityRaw) || quantityRaw < 1 || quantityRaw > 99) {
    return NextResponse.json(
      { ok: false, code: "quantity_out_of_range", message: "الكمية لازم تكون عدد صحيح من 1 لـ99." },
      { status: 422 },
    );
  }
  const quantity = quantityRaw;
  // What the page showed as the unit price. Not trusted: it has to be one of the page's own prices.
  const postedUnit = parseMoney(body.bundlePrice ?? (body.quantity == null ? body.total : NaN)) ?? NaN;

  if (!name || !phone || !governorate || !address) {
    return NextResponse.json({ ok: false, code: "missing_fields", message: "الاسم والموبايل والمحافظة والعنوان مطلوبين." }, { status: 400 });
  }
  // Eleven digits, 01… — the form the courier dials. A ten-digit number used to pass here and was
  // stored as written, so the same customer could be two rows.
  if (!isEgyptMobile(phone)) {
    return NextResponse.json({ ok: false, code: "bad_phone", message: "رقم الموبايل مش مظبوط — 11 رقم يبدأ بـ01." }, { status: 400 });
  }
  if (!landingId) {
    return NextResponse.json(
      { ok: false, code: "price_unknown", message: "الأوردر مش جاي من صفحة منشورة، فمفيش سعر أقدر أحسب منه الإجمالي." },
      { status: 422 },
    );
  }

  const sb = publicReader();

  // Whose order is this, and what does this page charge? Both answers come from the page's own row,
  // read here, server-side, because the browser could say anything.
  const page = await sb.from("landing_pages").select("workspace_id,body").eq("id", landingId).maybeSingle();
  // The database's own sentence is for the log, not for a shopper: it names tables and policies.
  if (page.error) {
    console.error("landing/order: page read failed", humanWriteError(page.error), { landingId });
    return NextResponse.json(
      { ok: false, code: "page_read_failed", message: "مقدرناش نقرا الصفحة دلوقتي — جرّب تاني بعد شوية." },
      { status: 400 },
    );
  }
  const row = page.data as { workspace_id?: string; body?: { facts?: PageFacts; options?: PageOptions } } | null;
  const workspaceId = row?.workspace_id ?? null;
  // A landing page asks for the box only when the merchant turned it on for that page. An older page
  // that never carried a box keeps taking orders — refusing them would close a shop that never asked.
  const terms = termsProblem({ accepted: body.termsAccepted, required: termsRequired(row?.body?.options) });
  if (terms) return NextResponse.json({ ok: false, code: terms.code, message: terms.message }, { status: 422 });
  // The quantity limits are the page's, read from the row that was published — the request only carries
  // how many the buyer wants.
  const limitProblem = qtyProblem(quantityRaw, qtyLimitsFrom(row?.body?.options));
  if (limitProblem) return NextResponse.json({ ok: false, code: limitProblem.code, message: limitProblem.message }, { status: 422 });
  const facts = row?.body?.facts ?? null;
  if (!facts) {
    return NextResponse.json(
      { ok: false, code: "price_unknown", message: "الصفحة اللي جاي منها الأوردر مفيهاش أسعار، فمش هسجّل رقم من عندي." },
      { status: 422 },
    );
  }

  // Delivery comes from the page's own published table — the exact numbers the customer was shown —
  // never from the browser and never from a table this visitor has no right to read. The order route
  // runs unauthenticated, so `shipping_rates` is closed to it by its own policy; the page's copy is
  // public, is what the form displayed, and is what the customer agreed to.
  //
  // A governorate the merchant never priced is refused, the same way the store's own routes refuse it
  // (`422 no_rate`). It used to be charged zero and the order landed: the customer was told delivery
  // was free, the merchant lost the money, and no report could see it because zero reads as «مجاني».
  // The live table first, the page's own copy as the fallback: a rate changed in settings never reached a
  // page nobody republished, so the customer was charged yesterday's shipping. The function behind the
  // table is readable by a visitor (the table itself is not), which is what makes this possible here.
  const liveRatesForShop = row?.workspace_id
    ? await liveRatesWithSource(sb, row.workspace_id, (row?.body?.options?.shipping ?? null) as Record<string, number> | null)
    : { rates: (row?.body?.options?.shipping ?? {}) as Record<string, number>, source: "page" as const };
  const pageCopy = (row?.body?.options?.shipping ?? null) as Record<string, number> | null;
  const rate = recordedRate(liveRatesForShop.rates, governorate);
  if (!rate.recorded || rate.price === null) {
    const refusal = rateRefusal(governorate, liveRatesForShop.rates as Record<string, number | null>);
    return NextResponse.json({ ok: false, code: refusal.code, message: refusal.message }, { status: 422 });
  }
  // The rate as a number, held in its own const: the narrowing above does not follow the value into the
  // callbacks below, and a `number | null` used in arithmetic is a compile error waiting to happen.
  const shippingPrice = rate.price;

  // The two rules the store already applies: delivery free over a threshold, and the courier's cash fee.
  // The landing route never read them, so the same order cost more here than in the store.
  const rules = shippingRules(row?.body?.options?.shippingRules);
  // One table for the one governorate this order is for: `lineTotal` is the function the store prices
  // with, and it is the only place the free-over rule and the fee are applied.
  const rateTable = { [governorate]: shippingPrice };

  const listed = [parseScrapedMoney(facts.price), ...(facts.bundles ?? []).map((item) => parseScrapedMoney(item?.price))]
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
  let unit: number | undefined;
  if (Number.isFinite(postedUnit)) {
    unit = listed.find((price) => Math.round(price) === Math.round(postedUnit));
  } else {
    // A page published before the form sent its unit price: it sent the total it had computed. That
    // total is accepted only when exactly one of the page's own prices reproduces it here — the
    // server still derives the number instead of copying the browser's.
    const legacyTotal = parseMoney(body.total) ?? NaN;
    if (Number.isFinite(legacyTotal)) {
      const matches = listed.filter((price) => {
        const priced = lineTotal(price, quantity, rateTable, governorate, rules);
        return priced.ok && Math.round(priced.total) === Math.round(legacyTotal);
      });
      if (matches.length === 1) unit = matches[0];
    }
  }
  if (unit === undefined) {
    return NextResponse.json(
      { ok: false, code: "price_not_listed", message: "الإجمالي المرسل مش ممكن يتطابق مع أي سعر في الصفحة، فمش هسجّل أوردر برقم مخترع." },
      { status: 422 },
    );
  }

  // The money, computed by the store's own function: the free-over rule and the cash fee included.
  const money = lineTotal(unit, quantity, rateTable, governorate, rules);
  if (!money.ok) {
    return NextResponse.json({ ok: false, code: money.code, message: money.message }, { status: 422 });
  }

  // The code the customer typed. The form carried it and this route never read it: a shopper with a
  // valid code paid full price on the landing page and the discount code was thrown away.
  const couponInput = normalizeCode(String(body.coupon ?? ""));
  let coupon: CouponRow | null = null;
  let discount = 0;
  if (couponInput) {
    const found = await sb
      .from("coupons")
      .select("id,code,kind,value,min_total,max_uses,uses_count,per_customer,starts_at,ends_at,active")
      .eq("workspace_id", workspaceId)
      // Exact match on the two spellings a code can be stored as — not a pattern. `ilike` let `*` through
      // as `%`, so typing a star took any coupon's discount.
      .in("code", couponCodeSpellings(couponInput))
      .limit(1);
    if (found.error) {
      return NextResponse.json(
        { ok: false, code: "coupon_read_failed", message: "مقدرناش نتأكد من الكود دلوقتي — جرّب تاني أو كمّل من غير كود." },
        { status: 400 },
      );
    }
    coupon = ((found.data ?? []) as CouponRow[])[0] ?? null;
    if (!coupon) {
      return NextResponse.json({ ok: false, code: "coupon_not_found", message: "الكود ده مش موجود على المتجر." }, { status: 422 });
    }
    // العدّ من الدالة اللي الحارس نفسه بيستخدمها (`0390`): رقم واحد، وتعريف واحد للعميل (الرقم المطبّع).
    // القراءة المحلية كانت بتعدّ `coupon_redemptions.phone` بالشكل اللي اتكتب، فـ`010…` و`+2010…`
    // كانوا رقمين هنا وواحد عند الحارس.
    const used = await sb.rpc("coupon_per_customer_uses", { p_coupon: coupon.id, p_phone: phone || "" });
    if (used.error || typeof used.data !== "number") {
      return NextResponse.json(
        { ok: false, code: "coupon_read_failed", message: "مقدرناش نتأكد من الكود دلوقتي — جرّب تاني أو كمّل من غير كود." },
        { status: 400 },
      );
    }
    const usedByPhone = used.data;
    const usedAll = await sb.from("coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", coupon.id);
    const check = couponCheck(coupon, { goods: money.unit * quantity, shipping: money.shipping, now: new Date(), usedByPhone, usedTotal: usedAll.error ? undefined : usedAll.count ?? 0 });
    if (!check.ok) {
      return NextResponse.json({ ok: false, code: "coupon_refused", message: check.message }, { status: 422 });
    }
    discount = check.discount;
  }
  // الخصم محدود بالبضاعة (`rawDiscount`)، فالإجمالي مستحيل يبقى سالب. القص في السكوت كان بيحوّل
  // حالة مستحيلة لرقم مقبول ويمشي — نفس عيلة «الحقل حفظ 1 بدل -1». لو حصل، ده خطأ في الحساب وعايز
  // يبان، مش يتقفل على صفر.
  const total = money.total - discount;

  // What the visit itself tells us, so the order's detail page can say where it came from instead of
  // leaving four rows blank. The country and the address come from the edge the request landed on;
  // the referrer is the only honest source for "came from". Nothing here is inferred when the header
  // is absent — the column stays null and the screen says «مش متسجل».
  const header = (name: string) => (request.headers.get(name) ?? "").trim();
  // هيدر الحافة، مش هيدر العميل: `x-forwarded-for` بيتكتب من الزائر، فالحد كان بيتلوي بيه.
  const ip = header("cf-connecting-ip") || null;
  const country = header("cf-ipcountry").toLowerCase();
  // هيدر Cloudflare بيكتبه الحافة نفسها وبيغلب أي قيمة من العميل؛ `x-forwarded-for` كان احتياطي
  // والزائر يقدر يكتبه — فاتشال. الرقم اللي بيتحسب عليه الحد لازم ييجي من الحافة.
  let referrerHost = "";
  try {
    const referrer = header("referer");
    if (referrer) referrerHost = new URL(referrer).host;
  } catch {
    referrerHost = "";
  }

  // The order is placed by one function in the database, not by an insert here.
  //
  // Three things had to be true together and none of them were: the limit has to be counted and
  // enforced in the same transaction as the write, the same press twice has to be one order, and the
  // lines the order sold have to land with it. An insert from this route could do none of them — two
  // requests in the same second both read a count under the limit and both wrote, a double click made
  // two parcels, and the lines were written by a second call that an anonymous visitor is not allowed
  // to make, which came back with no row and no error. `order_place` (0186) does all three behind one
  // advisory lock per (workspace, phone), and the lines are written by the same security-definer
  // function, so the order and what it sold land together or neither does.
  //
  // The page's own slug is copied onto the order so the row keeps saying which shop it came from even
  // after the page is edited or deleted. Absent on a page with no slug: the column stays null.
  const sourceSlug = String((row?.body as { slug?: string } | undefined)?.slug ?? "").trim();
  // الكتابة بمفتاح عام: `order_place` بتتحقق من السعر والإجمالي وتصفّر الأعمدة الإدارية في الفرع
  // غير المخصوص بس. بمفتاح الخدمة الحمايات دي كلها بتتخطى (سعر 1 على منتج بـ250 اتقبل في تجربة).
  // القرايات اللي فوق لسه على `publicReader()` — القراية محتاجة المفتاح، الكتابة لأ.
  // مفتاح التكرار: نفس الطلب اتبعت مرتين = أوردر واحد، في اللاندنج زي المتجر.
  const gate = await idempotencyGate({
    header: request.headers.get("x-idempotency-key"),
    workspaceId: String(workspaceId ?? ""),
    fields: { productId: (row as { product_id?: string | null } | null)?.product_id ?? null, variantId: null, quantity: Math.floor(quantity), phone: phone ?? "", total, governorate, coupon: coupon?.code ?? null },
    lookup: (ws, key) => sb.rpc("order_by_idempotency", { p_workspace: ws, p_key: key }),
    readOrderNo: (id) => sb.from("landing_orders").select("order_no").eq("id", id).maybeSingle(),
  });
  if (gate.kind === "reused") {
    return NextResponse.json({ ok: false, code: "idempotency_key_reused", message: "الطلب ده اتبعت بمفتاح مستخدم قبل كده لطلب تاني — حدّث الصفحة وجرّب تاني." }, { status: 422 });
  }
  if (gate.kind === "duplicate") {
    return NextResponse.json({ ok: true, duplicate: true, orderId: gate.orderId, number: gate.orderNo, total, discount, quantity: Math.floor(quantity) });
  }
  const placed = await callOrderPlace({
    ip,
    row: {
      // Always the id the response names: the browser's when it sent a valid one, a fresh one otherwise.
      id: orderId,
      landing_id: landingId,
      ...(sourceSlug ? { source: sourceSlug } : {}),
      // The channel, separate from the shop: `source` says which shop, this says which door.
      channel: "landing",
      workspace_id: workspaceId,
      name,
      phone,
      governorate,
      address,
      bundle,
      total,
      // The parts of the money, recorded as charged: without them the order detail cannot show the
      // discount or the fee, and a report reads the total as if nothing was taken off it.
      quantity,
      unit_price: money.unit,
      shipping: money.shipping,
      // The courier's cash fee, as its own column: it is charged inside the total, and a fee derived
      // back out of a total is a guess the moment anything else in the total moves.
      fee: money.fee,
      discount,
      ...(coupon ? { coupon_code: coupon.code } : {}),
      ...(notes ? { notes } : {}),
      // الشبكة اللي الأوردر جاي منها: `order_place` بيعدّ عليها حد الأوردرات لكل IP، ومن غيرها بيعدّ
      // صفر للأبد. البلد كان بيتسجل والـIP لأ — نص الحد شغال.
      ...(ip ? { ip } : {}),
      ...(country ? { ip_country: country } : {}),
      ...(referrerHost ? { session_source: referrerHost } : {}),
      first_seen_at: new Date().toISOString(),
      // Sent, not left to the table's default: the function refuses a row without it, and a default
      // that changes under the production path is an outage nobody edited a line for.
      // مفتاح التكرار وبصمته وحالته — من البوابة.
      ...gate.columns,
      status: "new",
      payment_status: "unpaid",
    },
    // What it sold, in the same transaction. The page carries no product id to attribute, so
    // `product_id` is null and no stock moves for a product nobody pointed at: the line names what was
    // sold, how many and at what price, which is what the reports and the returns form read.
    lines: [
      {
        product_id: null,
        variant_id: null,
        name: bundle || "—",
        qty: Math.floor(quantity),
        unit_price: money.unit,
      },
    ],
  });
  const failure = placeFailure(placed);
  if (failure) {
    console.error("landing/order: order not placed", failure.log, { landingId, orderId });
    return NextResponse.json({ ok: false, code: failure.code, message: failure.message }, { status: failure.status });
  }
  const answer = (placed.data ?? null) as PlaceAnswer | null;

  // A repeated press comes back with the first order's id, and the answer names that order either way:
  // the thank-you page and the tracking link point at the parcel that exists.
  const savedId = answer?.id ?? orderId;

  // A redemption is written only after the order exists, and checked: a refused insert comes back with
  // no error and no row, and a code whose counter never moves looks unlimited.
  // A repeated press is the same order: it must not spend the code a second time. The redemption and
  // the counter are written once, for the order that exists — otherwise one customer's double click
  // burns two uses of a coupon that may only have one.
  // **بلا رقم أوردر مفيش صف استهلاك.** خمس صفوف على الحي `order_id` بتاعهم فاضي، ومعناها «الكود اتحرق
  // على أوردر مش موجود»: العداد بيزيد ومفيش أوردر يتخصم منه. الصف بيتكتب لما الأوردر يبقى له رقم.
  // **`coupon_redemptions` بقى بيتكتب من `order_place` نفسها** (`0311`): الصف بيتولد جوه نفس الـtransaction
  // ومعاه `order_id` من أول لحظة. أي كتابة من التطبيق هنا بقت تكرار — والصفوف اللي `order_id` بتاعها
  // فاضي كانت بتيجي من الكتابة دي بالظبط. العداد (`coupons.uses_count`) لسه بيتكتب من هنا، ومصدر الحقيقة
  // هو صفوف الاستهلاك.
  if (coupon && savedId && !answer?.duplicate) {
    // العدّاد بيتكتب من **عدد صفوف الاستهلاك**، مش `coupon.uses_count + 1`. الزيادة على قيمة اتقرت قبل
    // كده بتخلي أوردرين متزامنين يكتبوا نفس الرقم (٣ و٣ → ٤ و٤) والعدّاد يتأخر عن الواقع، وفشل الكتابة
    // كان بيتسجل في اللوج وبس. العدد الحقيقي موجود في `coupon_redemptions` (اتكتب جوه معاملة الأوردر)،
    // فالكتابة دي بتقرّب العدّاد من الواقع كل مرة بدل ما تبعد عنه.
    const total = await sb.from("coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", coupon.id);
    if (total.error || typeof total.count !== "number") {
      console.error("landing/order: coupon counter not synced", total.error?.message ?? "no count returned", { coupon: coupon.id });
    } else {
      const counted = await sb.from("coupons").update({ uses_count: total.count }).eq("id", coupon.id).select("id");
      if (counted.error || !((counted.data ?? []) as unknown[]).length) {
        console.error("landing/order: coupon counter not written", counted.error?.message ?? "no row returned", { coupon: coupon.id });
      }
    }
  }

  // The order is the one event a merchant must hear about. The row is written with the service key
  // because the person placing the order is a visitor, and the notification feed belongs to the
  // workspace, not to them. A failed notification never fails the order: the sale is what matters,
  // and the response says the alert did not land.
  let notified = false;
  let pushedState = "none";
  let pushedCounts: { considered: number; sent: number } | null = null;
  if (workspaceId) {
    // The alert is written by the database function, never by this handler. The old block inserted the
    // notification itself with the service key and built its title from the visitor's own `name` and
    // `governorate`, so a stranger could type a sentence that appeared as an alert title in the
    // merchant's dashboard and was pushed to their phone. `notify_new_order` reads the name, the
    // governorate and the total from the order row itself and truncates what it writes.
    let alertId: string | null = null;
    try {
      const written = await sb.rpc("notify_new_order", {
        p_ws: workspaceId,
        p_title: "",
        p_body: "",
        p_order_no: null,
        p_total: total,
      });
      if (!written.error && typeof written.data === "string") alertId = written.data;
      else if (written.error) pushedState = "alert_failed";
    } catch {
      pushedState = "alert_failed";
    }
    notified = alertId !== null;
    if (alertId) {
      // What goes to the phone is read back from the row the function wrote, so the push says exactly
      // what the dashboard says — one sentence, built in one place.
      let title = "";
      let body = "";
      try {
        const row = await sb.from("notifications").select("title,body").eq("id", alertId).maybeSingle();
        const saved = row.data as { title?: string; body?: string } | null;
        title = saved?.title ?? "";
        body = saved?.body ?? "";
      } catch {
        title = "";
      }
      if (title) {
        try {
          const pushed = await pushNote(workspaceId, { title, body, event: "new_order" });
          pushedState = pushed.sent > 0 ? "sent" : pushed.skipped ?? "none";
          pushedCounts = { considered: pushed.considered, sent: pushed.sent };
        } catch (error) {
          // A code, not the provider's sentence: this string is in the response the shopper's browser reads.
        pushedState = "push_failed";
        }
      }
    }
  }
  return NextResponse.json({
    ok: true,
    // The id the row carries — the one the thank-you page and the tracking link will use — and the
    // number a customer reads back on the phone. The number is the shop's own (`0190`), not the first
    // eight characters of a uuid, which nobody can say out loud.
    orderId: savedId,
    number: placedNumber(answer, savedId),
    total,
    shipping: money.shipping,
    // Where the shipping was priced from, and whether the page the customer read had a different number.
    // A rate changed in settings never reached an unpublished page: the order says so instead of leaving
    // the difference to be found in a report.
    shippingSource: liveRatesForShop.source,
    shippingChanged: pageCopy !== null && pageCopy[governorate] !== undefined && Number(pageCopy[governorate]) !== shippingPrice,
    fee: money.fee,
    discount,
    coupon: coupon?.code ?? null,
    notified,
    pushed: pushedState,
    push_counts: pushedCounts,
    ...(workspaceId ? {} : { unscoped: true, message: "الأوردر اتسجل من غير لينك لاندنج معروف، فمش هيظهر في قايمة حد لحد ما يتربط بمشروع." }),
  });
}
