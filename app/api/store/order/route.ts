// A store order: the product's own price, the page's own shipping rate, and a row in the database.
//
// The landing page's order route prices a bundle from a published page's facts. A store has products
// instead, so this route reads the product row and the merchant's shipping rates and computes the
// total here. Nothing the browser sends is trusted as money: a posted price that disagrees with the
// row is refused, and a governorate with no rate is refused with its name.
//
// A product sold in sizes or colours is ordered by its variant: the option's own price is charged, the
// option's own count is taken down, and an order that names no option on a product that has options is
// refused — a parcel packed without the size the customer chose is the shop's mistake to prevent.
import { checkCartOrderBody } from "@/lib/store/cart-order-body";
import { NextResponse } from "next/server";
import { addressIsReal, BUY_REFUSALS } from "@/lib/orders/buy-form-check";
import { liveRows } from "@/lib/api/live-rows";
import { parseMoney } from "@/lib/store/price";
import { roundMoney } from "@/lib/money/round";
import { shownPrice } from "../../../../lib/store/money";
import { isConfigured } from "../../../../lib/config";
import { publicReader, publicWriter } from "../../../../lib/landing/public-reader";
import { lineTotal, shippingRules, type ShippingRates } from "../../../../lib/store/slice";
import { couponCheck, normalizeCode, type CouponRow } from "../../../../lib/store/coupons";
import { couponCodeSpellings } from "@/lib/coupons/code";
import { rateRefusal } from "../../../../lib/store/no-rate-is-two-different-things";
import { liveRatesWithSource, liveShippingRules } from "../../../../lib/orders/shipping";
import { humanWriteError } from "@/lib/ui/error-text";
import { callOrderPlace } from "../../../../lib/orders/place-call";
import { idempotencyGate } from "../../../../lib/orders/idempotency-gate";
import { placeFailure, placedNumber, type PlaceAnswer } from "../../../../lib/orders/place";
import { isEgyptMobile, normalizePhone } from "@/lib/orders/phone";
import { closedStoreRefusal, cookieValue } from "../../../../lib/storefront/maintenance";
import { STORE_KEY_COOKIE } from "../../../../lib/storefront/maintenance-cookie";
import { termsProblem } from "@/lib/store/terms";
import { qtyLimitsFrom, qtyProblem } from "@/lib/store/qty-limits";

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
  const productId = String(body.productId ?? "").trim();
  const name = String(body.name ?? "").trim();
  const phone = normalizePhone(body.phone);
  const governorate = String(body.governorate ?? "").trim();
  const address = String(body.address ?? "").trim();
  const quantity = parseMoney(body.quantity ?? 1) ?? NaN;
  // A preview prices the order without placing it: the shopper types a code and sees the total before
  // she commits, and nothing is written. The customer's own fields are only required to place it.
  const preview = body.preview === true;
  // نفس اسمين الكود في مسار السلة: `coupon` أو `couponCode` — حقل مش مفهوم مايتبلّعش.
  const couponShape = checkCartOrderBody(body);
  if (couponShape.couponConflict) return fail(400, "coupon_conflict", "الطلب فيه كودين كمبيون مختلفين (`coupon` و`couponCode`) — ابعت واحد بس.");
  const couponInput = normalizeCode(couponShape.coupon);
  const variantId = String(body.variantId ?? "").trim();
  if (!slug || !productId) return fail(400, "missing_target", "مفيش متجر أو منتج في الطلب.");
  if (!preview) {
    if (!name || !phone || !governorate || !address) {
      return fail(400, "missing_fields", "الاسم والموبايل والمحافظة والعنوان مطلوبين.");
    }
    if (!isEgyptMobile(phone)) return fail(400, "bad_phone", "رقم الموبايل مش مظبوط — 11 رقم يبدأ بـ01.");
    // نفس شرط العنوان اللي في مسار السلة والشاشة. قبل كده الراوت ده كان بيقبل أي نص غير فاضي
    // («asdfgh»، «12») ويكتب أوردر بعنوان وهمي — يعني رجوع COD وخسارة شحن على المتجر.
    if (!addressIsReal(address)) return fail(422, "bad_address", BUY_REFUSALS.address);
    // The box is the promise, and the server is what makes it real: a request that never rendered the
    // box arrives with no acceptance, and an order placed on terms nobody agreed to is not an order.
    const terms = termsProblem({ accepted: body.termsAccepted, required: true });
    if (terms) return fail(400, terms.code, terms.message);
  }

  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (page.error) return fail(400, "store_read_failed", humanWriteError(page.error));
  const store = page.data as { id: string; workspace_id: string; body?: { options?: { shipping?: ShippingRates; shippingRules?: unknown } } } | null;
  if (!store) return fail(404, "store_not_found", "المتجر مش موجود.");
  // الكاشير بيسأل نفس سؤال الصفحة: متجر مقفول للصيانة ماياخدش أوردر، حتى لو العميل عنده سلة جاهزة.
  const closed = closedStoreRefusal(store.body?.options, cookieValue(request.headers.get("cookie"), STORE_KEY_COOKIE));
  if (closed) return fail(409, closed.code, closed.message);

  // The page's own numbers. Reading `body.maxQty` here would make the limit the buyer's to raise.
  const limitProblem = qtyProblem(quantity, qtyLimitsFrom(store.body?.options));
  if (!preview && limitProblem) return fail(400, limitProblem.code, limitProblem.message);

  const product = await liveRows(
    () =>
      sb
        .from("store_products")
        .select("id,name,price,sale_price,displayed_price,currency,active,stock")
        .eq("id", productId)
        .eq("workspace_id", store.workspace_id)
        .is("deleted_at", null)
        .maybeSingle(),
    () =>
      sb
        .from("store_products")
        .select("id,name,price,sale_price,displayed_price,currency,active,stock")
        .eq("id", productId)
        .eq("workspace_id", store.workspace_id)
        .maybeSingle(),
  );
  if (product.error) return fail(400, "product_read_failed", humanWriteError(product.error));
  const row = product.data as { id: string; name: string; price: number | null; sale_price: number | null; displayed_price: number | null; currency: string | null; active: boolean; stock: number | null } | null;
  if (!row) return fail(404, "product_not_found", "المنتج مش موجود في المتجر ده.");
  // A product the merchant switched off is not for sale, however the request arrived: the page hides it,
  // and the API must refuse it too — otherwise a saved request keeps selling something the shop took off
  // the shelf.
  if (row.active === false) return fail(409, "not_for_sale", "المنتج ده مش متاح للبيع دلوقتي.");

  // The rates and the name of the place they came from: an order that answers with a total should be able
  // to say whether that total was priced off the live table or off a page nobody has republished since.
  const rateSource = await liveRatesWithSource(sb, store.workspace_id, store.body?.options?.shipping ?? null);
  const rates = rateSource.rates;
  // A page copy is the fallback, not the source: an order priced from it is worth a line in the log, so a
  // shop that never republished its page is visible instead of quietly charging last month's rates.
  if (rateSource.source === "page") console.warn("shipping priced from the page copy", { workspace: store.workspace_id });
  // A place the shop does not deliver to is a refusal, not a free delivery. An unset rate used to be
  // charged as zero, so an order to a governorate nobody priced went through with free shipping.
  const rateForPlace = rates[governorate];
  if (rateForPlace === undefined || rateForPlace === null || !Number.isFinite(Number(rateForPlace))) {
    // «مش بنوصّل» و«لسه محددتش سعر» حاجتين مختلفتين: العميل بيفهم الأولى إن المتجر بيقفل بلده، والتاجر
    // بيفتكر إنه قفل محافظة وهو ما لمسش حاجة.
    const refusal = rateRefusal(governorate, rates);
    return fail(422, refusal.code, refusal.message);
  }

  // The options this product is sold in. Only the live ones count: an option the shop stopped selling
  // is not a choice a customer can make, and it must not be the one that prices her order.
  const variantRead = await sb
    .from("store_variants")
    .select("id,label,price,stock,active")
    .eq("product_id", row.id)
    .eq("workspace_id", store.workspace_id)
    .eq("active", true);
  if (variantRead.error) return fail(400, "variant_read_failed", humanWriteError(variantRead.error));
  const variants = ((variantRead.data ?? []) as Array<{ id: string; label: string; price: number | null; stock: number | null }>).map((variant) => ({
    id: variant.id,
    label: variant.label,
    price: variant.price === null ? null : Number(variant.price),
    stock: variant.stock,
  }));
  const chosen = variantId ? variants.find((variant) => variant.id === variantId) ?? null : null;
  // Two refusals, both of them the customer's answer to give: a product with options needs one picked,
  // and an id that is not one of this product's live options is not a choice at all.
  if (variants.length && !variantId) return fail(422, "variant_required", "المنتج ده ليه خيارات — اختار المقاس أو اللون الأول.");
  if (variantId && !chosen) return fail(422, "variant_unknown", "الخيار اللي اخترتيه مش متاح على المنتج ده.");
  // A quantity the shop cannot sell is refused with the number the customer sent. This line used to
  // floor: 1.5 became one piece and 0 became a zero-quantity order, and neither side could tell which
  // number was real. The sentence names the number so the next report is not a hunt.
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    return fail(
      422,
      "quantity_out_of_range",
      `الكمية لازم تكون عدد صحيح من 1 لـ99 — إنت بعتت ${Number.isFinite(quantity) ? quantity : "قيمة مش رقم"}.`,
    );
  }
  const qty = quantity;
  if (chosen && chosen.stock !== null && chosen.stock < qty) {
    return fail(409, "sold_out", `${row.name} — ${chosen.label}: العدد المتبقي ${chosen.stock} بس.`);
  }
  // The same guard the options carry, on the product itself: a product counted without options must not
  // be sold past its count either. Without this the order was written and the count was clamped to zero
  // with an «oversold» movement — a sale the shop cannot deliver.
  // A product counted at zero is out, whatever the quantity says. The comparison below covers it, but a
  // stored «0» that arrives as a string has bitten this path before, so zero is refused on its own.
  if (!chosen && row.stock !== null && Number(row.stock) <= 0) {
    return fail(409, "sold_out", `${row.name}: خلص من المخزن.`);
  }
  if (!chosen && row.stock !== null && row.stock < qty) {
    return fail(409, "sold_out", `${row.name}: العدد المتبقي ${row.stock} بس.`);
  }

  const unitPrice = chosen && chosen.price !== null ? chosen.price : shownPrice(row);
  // Same read as the cart: live source first, the page's copy as the fallback.
  const rules = await liveShippingRules(sb, store.workspace_id, store.body?.options?.shippingRules ?? null);
  const money = lineTotal(unitPrice, quantity, rates, governorate, rules);
  if (!money.ok) return fail(money.code === "no_rate" ? 422 : 400, money.code, money.message);

  // The code is resolved against this store only, matched without regard to letter case, and every
  // rule that decides whether it may be used lives in lib/store/coupons so it can be tested without
  // placing an order.
  let coupon: CouponRow | null = null;
  let discount = 0;
  if (couponInput) {
    const found = await sb
      .from("coupons")
      .select("id,code,kind,value,min_total,max_uses,uses_count,per_customer,starts_at,ends_at,active")
      .eq("workspace_id", store.workspace_id)
      // Exact match on the two spellings a code can be stored as — not a pattern. `ilike` let `*` through
      // as `%`, so typing a star took any coupon's discount.
      .in("code", couponCodeSpellings(couponInput))
      .limit(1);
    if (found.error) return fail(400, "coupon_read_failed", humanWriteError(found.error));
    coupon = ((found.data ?? []) as CouponRow[])[0] ?? null;
    if (!coupon) return fail(422, "coupon_not_found", "الكود ده مش موجود على المتجر.");
    // العدّ من دالة القاعدة نفسها (`0390`) — نفس الرقم اللي الحارس بيقارن بيه، وبنفس تعريف العميل.
    const used = await sb.rpc("coupon_per_customer_uses", { p_coupon: coupon.id, p_phone: phone || "" });
    if (used.error) return fail(400, "coupon_read_failed", humanWriteError(used.error));
    if (typeof used.data !== "number") return fail(400, "coupon_read_failed", "مقدرناش نعدد استخدام الكود على الرقم ده — جرّب تاني.");
    const usedByPhone = used.data;
    const usedAll = await sb.from("coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", coupon.id);
    const check = couponCheck(coupon, { goods: money.unit * Math.floor(quantity), shipping: money.shipping, now: new Date(), usedByPhone, usedTotal: usedAll.error ? undefined : usedAll.count ?? 0 });
    if (!check.ok) return fail(422, "coupon_refused", check.message);
    discount = check.discount;
  }
  const total = money.total - discount;

  if (preview) {
    return NextResponse.json({
      ok: true,
      preview: true,
      unit: money.unit,
      shipping: money.shipping,
      fee: money.fee,
      quantity: Math.floor(quantity),
      discount,
      total,
      coupon: coupon?.code ?? null,
      variant: chosen?.label ?? null,
    });
  }

  // The connection, read the same way the landing form reads it. Without it the row's `ip` stays null
  // and the network limit counts nothing here: it would look at zero rows forever and report a clean
  // pass. The phone limit is per customer; this one is the only limit a bot changing numbers meets.
  const header = (name: string) => (request.headers.get(name) ?? "").trim();
  // الشبكة اللي الأوردر جاي منها: `order_place` بيعدّ عليها حد الأوردرات لكل IP، ومن غيرها بيعدّ صفر
  // للأبد. الهيدر ده بتكتبه حافة Cloudflare، والزائر مايقدرش يزوّره.
  const ip = header("cf-connecting-ip") || null;
  // هيدر Cloudflare بيكتبه الحافة نفسها وبيغلب أي قيمة من العميل؛ `x-forwarded-for` كان احتياطي
  // والزائر يقدر يكتبه — فاتشال. الرقم اللي بيتحسب عليه الحد لازم ييجي من الحافة.

  // The count, the duplicate look and the write are one step inside the database (`order_place`): the
  // route used to count here and then insert, so two requests in the same moment both read a count
  // under the limit and both wrote, and a double click on the confirm button made two parcels for one
  // customer. The phone and the connection travel inside the row, because the function counts what it
  // is given — a row without an `ip` would count one bucket for the whole world.
  // الكتابة بمفتاح عام: `order_place` بتتحقق من السعر والإجمالي وتصفّر الأعمدة الإدارية في الفرع
  // غير المخصوص بس. بمفتاح الخدمة الحمايات دي كلها بتتخطى (سعر 1 على منتج بـ250 اتقبل في تجربة).
  // القرايات اللي فوق لسه على `publicReader()` — القراية محتاجة المفتاح، الكتابة لأ.
  // مفتاح التكرار قبل الكتابة: نفس الطلب اتبعت مرتين = أوردر واحد (البوابة مشتركة مع المسارين التانيين).
  const gate = await idempotencyGate({
    header: request.headers.get("x-idempotency-key"),
    workspaceId: store.workspace_id,
    fields: { productId: row.id, variantId: chosen?.id ?? null, quantity: Math.floor(quantity), phone, total, governorate, coupon: coupon?.code ?? null },
    lookup: (ws, key) => sb.rpc("order_by_idempotency", { p_workspace: ws, p_key: key }),
    readOrderNo: (orderId) => sb.from("landing_orders").select("order_no").eq("id", orderId).maybeSingle(),
  });
  if (gate.kind === "reused") {
    return fail(422, "idempotency_key_reused", "الطلب ده اتبعت بمفتاح مستخدم قبل كده لطلب تاني — حدّث الصفحة وجرّب تاني.");
  }
  // إعادة إرسال: نفس الأوردر اللي موجود، ومفيش كتابة تانية (ولا استهلاك كوبون تاني ولا تنبيه تاني).
  if (gate.kind === "duplicate") {
    return NextResponse.json({ ok: true, duplicate: true, orderId: gate.orderId, number: gate.orderNo, total, discount, quantity: Math.floor(quantity), product: row.name, variant: chosen?.label ?? null });
  }
  const placed = await callOrderPlace({
    ip,
    row: {
      // The workspace is what every screen filters orders by. A row without it is invisible on the
      // orders page and in the dashboard — the order lands and nobody can see it, which is worse than
      // a refusal the customer can read.
      workspace_id: store.workspace_id,
      landing_id: store.id,
      // Which shop this came from, on the order itself: the store and the cart both write it, and this
      // route did not — so an order placed from a product page read «مش متسجل» in the source column, and
      // a report could not tell a shop order from a hand-typed one.
      source: slug,
      // Which door this came through, so a report can answer «where do my orders come from» without
      // reading a slug. `source` keeps saying which shop; this says which screen.
      channel: "store",
      // The product row the line was bought from. The stock trigger reads it when the line has no
      // variant: without it a product sold without options never loses a piece.
      product_id: row.id,
      name,
      phone,
      governorate,
      address,
      // The code travels with the order's own line, so the merchant reading the order sees which code
      // paid part of it without opening a second screen. The chosen option is part of that line: the
      // person packing the parcel reads the same sentence the customer chose.
      bundle: `${row.name}${chosen ? ` — ${chosen.label}` : ""} × ${quantity}`,
      total,
      // The discount as a number and the code as a value, not as words inside `bundle`.
      discount,
      coupon_code: coupon?.code ?? null,
      // The split the customer was quoted, recorded as charged: without it the order detail has no
      // shipping row and prints the total as the unit price. Same three columns the cart order writes.
      shipping: money.shipping,
      // The courier's cash fee, as its own column: charged inside the total, recorded beside it.
      fee: money.fee,
      quantity: Math.floor(quantity),
      unit_price: roundMoney(money.unit),
      // مفتاح التكرار وبصمته وحالته — من البوابة، مش محسوبين هنا.
      ...gate.columns,
      status: "new",
      // Sent, not left to the table's default: the function refuses a row without it, and a default
      // that changes under the production path is an outage nobody edited a line for.
      payment_status: "unpaid",
      // Which option was bought, as its own column: the line above says it in words, and this lets a
      // report count a size without reading Arabic text.
      variant_id: chosen?.id ?? null,
      // مفيش `ip` في الصف: `order_place` بقيت بتقرا الاتصال من هيدر الحافة نفسه. الرقم اللي بيتحسب عليه
      // الحد مايتكتبش من العميل — وده كان الثغرة (٦ من ٦ أوردرات بتعدّي برقم مزوّر).
    },
    // What it sold, written by the same function in the same transaction. This path used to write the
    // line with a second call an anonymous visitor is not allowed to make, and that call came back with
    // no row and no error — the order landed, the line did not.
    lines: [
      {
        product_id: row.id,
        variant_id: chosen?.id ?? null,
        name: `${row.name}${chosen ? ` — ${chosen.label}` : ""}`,
        qty: Math.floor(quantity),
        unit_price: roundMoney(money.unit),
      },
    ],
  });
  const failure = placeFailure(placed);
  if (failure) {
    // The whole reply, not a summary: the code the database gave is what names the fix.
    console.error("store/order: order not placed", failure.log, { product: row.id });
    return fail(failure.status, failure.code, failure.message);
  }
  const answer = (placed.data ?? null) as PlaceAnswer | null;
  const id = answer?.id ?? null;
  // The number the customer reads back. The function returns it (`0190`); the first eight characters of
  // the id are the fallback a page that predates it used.
  const orderNo = placedNumber(answer, id);
  // A repeated press is the same order: the answer names the order that exists, and nothing below may
  // run twice for it — the coupon would spend a second use and the alert would ring twice.
  const duplicate = answer?.duplicate === true;
  if (!id) return fail(500, "order_write_failed", "الأوردر ماتسجّلش — جرّب تاني أو كلّمنا على واتساب.");

  // The count is taken by the trigger on this row (`order_stock_apply`), not here.
  //
  // This route used to subtract as well, and subtract *after* the insert: when the trigger had already
  // taken the last piece, the guarded update it ran matched no row, the route answered «خلص من المخزون»,
  // and the order row stayed behind — a cancelled order the shop never agreed to and a customer who was
  // told the size was gone. The availability check above the insert is the refusal now: an order that is
  // accepted is never cancelled for stock afterwards, and the trigger is the one place that moves a count.
  //
  // The shop owner hears about the order without opening the dashboard. Only facts are sent; the
  // sentence is built inside the database function.
  if (id) {
    try {
      await sb.rpc("notify_new_order", {
        p_ws: store.workspace_id,
        p_title: "أوردر جديد",
        p_body: "",
        p_order_no: orderNo,
        p_total: total,
      });
    } catch {
      // The order stands even if the alert does not.
    }
  }

  if (coupon && id && !duplicate) {
    // `0311`: صف الاستهلاك بيتكتب جوه `order_place` ومعاه `order_id` من الأول. التطبيق بيكتب العداد بس.
    // العدّاد بيتكتب من **عدد صفوف الاستهلاك نفسها**، مش `uses_count + 1` على قيمة قديمة: القراية
    // والكتابة مش ذرّية، فأوردرين في نفس اللحظة بيكتبوا نفس الرقم والعداد بيضيع واحد.
    // (نفس القاعدة في `cart-order` و`landing/order`.)
    const total = await sb.from("coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", coupon.id);
    if (total.error || typeof total.count !== "number") {
      console.error("store/order: coupon counter not synced", total.error?.message ?? "no count returned", { coupon: coupon.id });
    } else {
      const counted = await sb.from("coupons").update({ uses_count: total.count }).eq("id", coupon.id).select("id");
      if (counted.error || !((counted.data ?? []) as unknown[]).length) {
        console.error("store/order: coupon counter not written", counted.error?.message ?? "no row returned", { coupon: coupon.id });
      }
    }
  }
  return NextResponse.json({
    ok: true,
    orderId: id,
    number: orderNo ?? (id ? id.slice(0, 8) : null),
    unit: money.unit,
    shipping: money.shipping,
    // Which copy the shipping was priced from: the live table, the function over it, or the page's own
    // copy. A total that looks right and came from a stale page is a different fact, and this names it.
    shippingSource: rateSource.source,
    rulesSource: rules.source,
    fee: money.fee,
    total,
    discount,
    coupon: coupon?.code ?? null,
    quantity: Math.floor(quantity),
    product: row.name,
    variant: chosen?.label ?? null,
  });
}
