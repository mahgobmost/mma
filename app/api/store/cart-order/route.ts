// A whole cart, priced on the server: every line's price comes from the store's own row, the shipping
// from the merchant's own rate, and the code from the coupon rules. Nothing the browser sent is money.
//
// The cart travels as ids and quantities only — see lib/store/cart — so a shopper cannot edit a price
// into the form, and a product that went off sale between the cart and the order is refused by name.
import { CART_ORDER_KEYS, checkCartOrderBody } from "@/lib/store/cart-order-body";
import { NextResponse } from "next/server";
import { addressIsReal, BUY_REFUSALS } from "@/lib/orders/buy-form-check";
import { liveRows } from "@/lib/api/live-rows";
import { roundMoney } from "@/lib/money/round";
import { isConfigured } from "../../../../lib/config";
import { publicReader, publicWriter } from "../../../../lib/landing/public-reader";
import { cartSummary, normalizeCart, priceCart } from "../../../../lib/store/cart";
import { shippingRules } from "../../../../lib/store/slice";
import { shownPrice } from "../../../../lib/store/money";
import { couponCheck, normalizeCode, type CouponRow } from "../../../../lib/store/coupons";
import { couponCodeSpellings } from "@/lib/coupons/code";
import { readStoreOptions } from "../../../../lib/store/store-options";
import type { ShippingRates } from "../../../../lib/store/slice";
import { sendEmail } from "../../../../lib/email/brevo";
import { orderConfirmationEmail } from "../../../../lib/email/order-confirmation";
import { liveRatesWithSource, liveShippingRules } from "../../../../lib/orders/shipping";
import { rateRefusal } from "../../../../lib/store/no-rate-is-two-different-things";
import { humanWriteError } from "@/lib/ui/error-text";
import { closedStoreRefusal, cookieValue } from "../../../../lib/storefront/maintenance";
import { STORE_KEY_COOKIE } from "../../../../lib/storefront/maintenance-cookie";
import { callOrderPlace } from "../../../../lib/orders/place-call";
import { idempotencyGate } from "../../../../lib/orders/idempotency-gate";
import { placeFailure, placedNumber, type PlaceAnswer } from "../../../../lib/orders/place";
import { isEgyptMobile, normalizePhone } from "@/lib/orders/phone";

export const dynamic = "force-dynamic";

// How long a repeat of the same bag counts as the same order. Long enough to cover a connection that
// dropped and a customer who waited a minute before trying again; short enough that a second purchase of
// the same thing on purpose — a replacement, a gift — is a new order.
const RECENT_ORDER_MS = 15 * 60 * 1000;

function fail(status: number, code: string, message: string, extra?: Record<string, unknown>) {
  // `extra` **قبل** `code`/`message`: أي حقل زيادة مايغطّيش الكود والجملة اللي العميل بيقراها.
  // كان متأخر، فـ`extra` فيه `code` و`message` كانوا بيستبدلوا الاتنين الصح بنص Postgres الخام.
  return NextResponse.json({ ...(extra ?? {}), ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail(400, "bad_body", "الطلب مش JSON صالح.");
  }
  // شكل الجسم الأول: أي حقل مش في الجرد بيترفض بـ400، والكود بيتقري من `coupon` أو `couponCode`.
  const shape = checkCartOrderBody(body);
  if (shape.unknownKeys.length) {
    return fail(400, "unknown_field", `الطلب فيه حقل مش معروف: «${shape.unknownKeys[0]}» — مش هنعدّيه وأنا مش فاهمه. الحقول المقبولة: ${CART_ORDER_KEYS.join(" · ")}.`);
  }
  if (shape.couponConflict) {
    return fail(400, "coupon_conflict", "الطلب فيه كودين كمبيون مختلفين (`coupon` و`couponCode`) — ابعت واحد بس.");
  }
  const slug = String(body.slug ?? "").trim();
  const governorate = String(body.governorate ?? "").trim();
  const name = String(body.name ?? "").trim();
  const phone = normalizePhone(body.phone);
  const address = String(body.address ?? "").trim();
  // Optional: the confirmation address, when the shopper chose to give one.
  const email = String(body.email ?? "").trim().slice(0, 160);
  const preview = body.preview === true;
  // The number is checked on the server, not only in the form: a POST straight at this route with a
  // number the courier cannot dial is refused. A preview is a price quote, not an order, so it does not
  // need the number — the check belongs to the order, and asking for a phone to show a total blocked
  // the cart on the step before the customer had typed anything.
  // A preview with nothing typed is a price quote and passes; a number that was typed and is wrong is
  // refused in a preview too (the shopper should hear it before she reaches the button); a real order is
  // refused in both cases.
  const phoneTyped = phone.length > 0;
  if (!isEgyptMobile(phone) && (!preview || phoneTyped)) {
    return fail(422, "bad_phone", "اكتب رقم موبايل صح (11 رقم يبدأ بـ01).");
  }
  const couponInput = normalizeCode(shape.coupon);
  const lines = normalizeCart(body.items);
  if (!slug) return fail(400, "missing_target", "مفيش متجر في الطلب.");
  if (!lines.length) return fail(400, "empty_cart", "السلة فاضية.");
  if (!preview) {
    if (!name || !phone || !governorate || !address) return fail(400, "missing_fields", "الاسم والموبايل والمحافظة والعنوان مطلوبين.");
    // نفس شرط الشاشة: عنوان وهمي («شارع 1» أو «ااااا») بيسجل أوردر بيرجع COD — والعنوان مش بيتحقق
    // منه في أي مكان تاني، فالسيرفر بيقول لأ بنفس الجملة اللي تحت الحقل.
    if (!addressIsReal(address)) return fail(422, "bad_address", BUY_REFUSALS.address);
    if (!/^0?1[0-9]{9}$/.test(phone)) return fail(400, "bad_phone", "رقم الموبايل مش مظبوط.");
  }
  if (!governorate) return fail(400, "missing_governorate", "اختار المحافظة عشان الشحن يتحسب.");

  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (page.error) return fail(400, "store_read_failed", humanWriteError(page.error));
  let row = page.data as { id: string; workspace_id: string; body?: { options?: { shipping?: ShippingRates } } } | null;
  // اللينك ممكن يكون في العمود `slug` (0133) مش جوّه `body`. المتجر اللي اتنشر بالمسار التاني كان بياخد
  // 404 من هنا ويفتح عادي من `/s/<slug>` — قارئين لحقيقة واحدة بشكلين.
  if (!row) {
    const byColumn = await sb
      .from("landing_pages")
      .select("id,workspace_id,body")
      .eq("slug", slug)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (byColumn.error) return fail(400, "store_read_failed", humanWriteError(byColumn.error));
    row = byColumn.data as typeof row;
  }
  // نفس بوابة الصفحة، في الكاشير: متجر مقفول للصيانة ماياخدش سلة.
  if (row) {
    const closed = closedStoreRefusal(row.body?.options, cookieValue(request.headers.get("cookie"), STORE_KEY_COOKIE));
    if (closed) return fail(409, closed.code, closed.message);
  }
  const store = row;
  if (!store) {
    return fail(404, "store_not_found", "المتجر مش موجود.", {
      slug,
      looked: ["body->>slug", "slug"],
    });
  }

  // The rates and the name of the place they came from: an order that answers with a total should be able
  // to say whether that total was priced off the live table or off a page nobody has republished since.
  const rateSource = await liveRatesWithSource(sb, store.workspace_id, store.body?.options?.shipping ?? null);
  const rates = rateSource.rates;
  // A page copy is the fallback, not the source: an order priced from it is worth a line in the log, so a
  // shop that never republished its page is visible instead of quietly charging last month's rates.
  if (rateSource.source === "page") console.warn("shipping priced from the page copy", { workspace: store.workspace_id });
  const rate = rates[governorate];
  if (rate === undefined || !Number.isFinite(rate)) {
    // The shopper is not the merchant: «تتضاف من إعدادات الشحن» is an instruction to somebody who has
    // settings, and the person reading this has none. The shop simply does not reach that place yet, and
    // says so in a sentence a customer can act on.
    // الرسالة من `lib/store/no-rate-is-two-different-things.ts`، مش مكتوبة هنا: كانت إنجليزي في راوت
    // عربي، والفرق بين «المتجر لسه محددش سعر» و«مش بنوصّل هناك» هو اللي بيقول للعميل يعمل إيه.
    const refusal = rateRefusal(governorate, rates);
    return fail(422, refusal.code, refusal.message);
  }

  // A line the shop cannot sell is refused with its own number. `priceCart` clamps — a zero line is
  // dropped, 1.5 is rounded down, 500 is capped at 99 — so the shopper's bag silently became a
  // different bag and the order said nothing about it. The refusal names the line.
  for (const line of lines) {
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 99) {
      return fail(
        422,
        "quantity_out_of_range",
        `الكمية لازم تكون عدد صحيح من 1 لـ99 — السطر فيه ${Number.isFinite(line.qty) ? line.qty : "قيمة مش رقم"}.`,
      );
    }
  }

  const rows = await liveRows(
    () =>
      sb
        .from("store_products")
        .select("id,name,price,sale_price,displayed_price,active,stock")
        .in("id", lines.map((line) => line.productId))
        .eq("workspace_id", store.workspace_id)
        .is("deleted_at", null),
    () =>
      sb
        .from("store_products")
        .select("id,name,price,sale_price,displayed_price,active,stock")
        .in("id", lines.map((line) => line.productId))
        .eq("workspace_id", store.workspace_id),
  );
  if (rows.error) return fail(400, "product_read_failed", humanWriteError(rows.error));
  // The options of those products, so a line that names a variant is priced by the variant and a
  // product that is sold in sizes is refused when no size was chosen.
  const variantRead = await sb
    .from("store_variants")
    .select("id,product_id,label,price,stock,active")
    .in("product_id", lines.map((line) => line.productId))
    .eq("workspace_id", store.workspace_id);
  if (variantRead.error) return fail(400, "variant_read_failed", humanWriteError(variantRead.error));
  const variantsByProduct: Record<string, Array<{ id: string; label: string; price: number | null; stock: number | null; active: boolean }>> = {};
  ((variantRead.data ?? []) as Array<{ id: string; product_id: string; label: string; price: number | null; stock: number | null; active: boolean }>).forEach((variant) => {
    const list = variantsByProduct[variant.product_id] ?? [];
    list.push({ id: variant.id, label: variant.label, price: variant.price === null ? null : Number(variant.price), stock: variant.stock, active: variant.active });
    variantsByProduct[variant.product_id] = list;
  });
  const prices = Object.fromEntries(
    // The shop sells at its displayed price; the list price is what gets crossed out, not charged.
    ((rows.data ?? []) as Array<{ id: string; name: string; price: number | null; sale_price: number | null; displayed_price: number | null }>).map((row) => [row.id, { name: row.name, price: shownPrice(row), variants: variantsByProduct[row.id] ?? [] }]),
  );
  const priced = priceCart(lines, prices, Number(rate));
  if (!priced.ok) return fail(422, "cart_refused", priced.message);
  const { pricing } = priced;

  // The delivery the customer will actually pay is decided first: the free-over rule is about the goods,
  // and the cash fee is a line of its own. The coupon is then checked against that final delivery, not
  // against the rate before the rule was applied. It used to be the other way round, so a free-shipping
  // code took the delivery off twice: 300 goods + 50 delivery with a free-shipping code and a 300
  // threshold came to 250 instead of 300, and the shop paid the 50.
  // The rules read the same way the rates do: a live source when the database has one, the page's own
  // copy when it does not. Reading only the page meant a second store in the workspace charged the rules
  // of whichever page the settings screen happened to write — or none at all.
  const rules = await liveShippingRules(
    sb,
    store.workspace_id,
    (store as { body?: { options?: { shippingRules?: { freeOver?: number | null; codFee?: number | null } } } }).body?.options?.shippingRules ?? null,
  );
  const freeShip = rules.freeOver !== null && rules.freeOver !== undefined && pricing.goods >= rules.freeOver;
  const shipping = freeShip ? 0 : pricing.shipping;
  const fee = rules.codFee ?? 0;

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
    // الحد الكلي بيتقاس بعدد صفوف الاستهلاك، مش بعدّاد مكتوب على صف الكوبون: العدّاد مابيتحدّثش من كل
    // مسار، والصفوف هي السجل. لو القراية نفسها فشلت، `couponCheck` بيرجع للعدّاد بدل ما يفتح الحد.
    const usedAll = await sb.from("coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", coupon.id);
    const check = couponCheck(coupon, { goods: pricing.goods, shipping, now: new Date(), usedByPhone, usedTotal: usedAll.error ? undefined : usedAll.count ?? 0 });
    if (!check.ok) return fail(422, "coupon_refused", check.message);
    discount = check.discount;
  }
  // One total, from the numbers above and nothing else: the goods, the delivery as decided, the fee the
  // customer was shown, less the code. The same three numbers are written on the order row.
  // من غير قص: إجمالي سالب معناه خطأ في الحساب، والقص بيخفيه وبيحفظ أوردر برقم كداب.
  const total = roundMoney(pricing.goods + shipping + fee - discount);

  // «Is there already an order for this bag?» — the question the cart asks when the shopper comes back.
  //
  // The worst moment in a shop is the one where the customer cannot tell whether she bought anything: the
  // connection died while the order was being written, the screen never heard back, and she either presses
  // again or leaves and buys somewhere else. The order row is the record, so it is read: a bag with the
  // same contents and the same total from the same number inside the window is an order she already has.
  //
  // This call only reads. A repeat that is meant to be an order goes through `order_place`, which owns the
  // duplicate look and the write in one transaction; two places deciding «this is the same order» would
  // drift, and the one that drifts is the one that ships a second parcel.
  if (body.recover === true) {
    const since = new Date(Date.now() - RECENT_ORDER_MS).toISOString();
    const recent = await sb
      .from("landing_orders")
      .select("id,order_no,total,created_at")
      .eq("workspace_id", store.workspace_id)
      .eq("phone", phone)
      .eq("bundle", cartSummary(pricing.lines))
      .eq("total", total)
      .gte("created_at", since)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (recent.error) return fail(400, "recover_read_failed", humanWriteError(recent.error));
    const found = (recent.data as { id: string; order_no: number | null; total: number } | null) ?? null;
    return NextResponse.json({
      ok: true,
      found: Boolean(found),
      orderId: found?.id ?? null,
      number: found ? String(found.order_no ?? found.id.slice(0, 8)) : null,
      total: found ? Number(found.total) : null,
      total_now: total,
    });
  }

  // Nothing off the shelf is sold twice: a product the merchant switched off is refused, and a line is
  // refused when its count no longer covers it. The database trigger clamps at zero and records an
  // «oversold» movement, which is a number to fix later — not a customer to promise a parcel to.
  const productRows = (rows.data ?? []) as Array<{ id: string; name: string; active: boolean; stock: number | null }>;
  for (const line of pricing.lines) {
    const product = productRows.find((item) => item.id === line.productId);
    if (!product) return fail(422, "product_gone", "منتج في السلة مش موجود في المتجر.");
    if (product.active === false) return fail(409, "not_for_sale", `${product.name} مش متاح للبيع دلوقتي.`);
    const variant = line.variantId ? variantsByProduct[product.id]?.find((item) => item.id === line.variantId) ?? null : null;
    const counted = variant ? variant.stock : product.stock;
    if (counted !== null && counted !== undefined && Number(counted) <= 0) {
      // The numbers, not just «خلص»: the page showed a count and the order was refused against another,
      // so the sentence has to carry both or the next report is a hunt.
      return fail(
        409,
        "sold_out",
        `${product.name}${variant ? ` — ${variant.label}` : ""}: المتاح ${counted ?? 0} والمطلوب ${line.qty} — قلّلي الكمية أو شيليه من السلة.`,
      );
    }
    if (counted !== null && counted !== undefined && counted < line.qty) {
      return fail(409, "sold_out", `${product.name}${variant ? ` — ${variant.label}` : ""}: العدد المتبقي ${counted} بس.`);
    }
  }

  if (preview) {
    return NextResponse.json({
      ok: true,
      preview: true,
      goods: pricing.goods,
      shipping,
      fee,
      discount,
      total,
      coupon: coupon?.code ?? null,
      lines: pricing.lines.map((line) => ({ name: line.name, qty: line.qty, unit: line.unit, line: line.line })),
    });
  }

  // The connection, read the same way the landing form reads it. Without it the row's `ip` stays null
  // and the network limit counts nothing here: it would look at zero rows forever and report a clean
  // pass. The phone limit is per customer; this one is the only limit a bot changing numbers meets.
  const header = (name: string) => (request.headers.get(name) ?? "").trim();
  // هيدر Cloudflare بيكتبه الحافة نفسها وبيغلب أي قيمة من العميل؛ `x-forwarded-for` كان احتياطي
  // والزائر يقدر يكتبه — فاتشال. الرقم اللي بيتحسب عليه الحد لازم ييجي من الحافة.

  const order = {
      workspace_id: store.workspace_id,
      landing_id: store.id,
      // The shop this cart was bought from, kept on the order: a page can be renamed or deleted later,
      // and the order still has to say where it came from.
      source: slug,
      channel: "store",
      name,
      phone,
      governorate,
      address,
      bundle: cartSummary(pricing.lines),
      // The discount and the code as their own columns: `bundle` is a sentence for a human, and a
      // report reading a number out of it was reading a sentence.
      discount,
      coupon_code: coupon?.code ?? null,
      total,
      // The split, recorded as it was charged. Without these three the order detail had no shipping to
      // print and fell back to showing the total as the unit price, so a 450 product with 75 delivery
      // read as one line of 525 and «رسوم التوصيل مش متسجل» — a wrong number in the money screens.
      shipping,
      // رسوم التحصيل. الإجمالي بيتحسب `بضاعة + شحن + رسوم − خصم`، والقيد في القاعدة بيقيس نفس المعادلة
      // على الأعمدة. الصف ده كان بيبعت `shipping` و`total` ويسيب `fee`، فالقيد شاف ٣٩٩ مكان ٤١٤ ورفض
      // الصف بـ23514 — يعني إحنا اللي قفلنا البيع على المتجر، مش العميل.
      fee,
      quantity: pricing.lines.reduce((sum, line) => sum + line.qty, 0),
      // The unit price to the piastre: `landing_orders.unit_price` is numeric(12,2), and the pound
      // rounding here wrote a number the order detail then printed back as the charged price.
      // A line whose unit price is not a number is not a free line: writing 0 put a product on the order at
      // no price at all. Unknown stays null, and the money screens print «مش متسجل».
      unit_price:
        pricing.lines.length === 1 && typeof pricing.lines[0]?.unit === "number" && Number.isFinite(pricing.lines[0]?.unit)
          ? roundMoney(pricing.lines[0]!.unit)
          : null,
      // الشبكة اللي الأوردر جاي منها. `order_place` بيقراها من `p_row->>'ip'`، ومن غيرها الحد لكل IP
      // بيعدّ صفر للأبد — الحد شغال، واللي بيعدّه فاضي. الهيدر ده بتكتبه حافة Cloudflare، والعميل مايقدرش
      // يزوّره.
      status: "new",
      // Sent, not left to the table's default: the function refuses a row without it, and a default
      // that changes under the production path is an outage nobody edited a line for.
      payment_status: "unpaid",
      // The connection the cart came from, recorded on the row: the network limit below reads it back.
    };
  // The email column arrives with its own migration. An order must never be lost because a column the
  // customer did not even have to fill is missing, so a write that fails on that column is retried
  // without it.
  // The count, the duplicate look and the write are one step inside the database (`order_place`). The
  // route used to count here and then insert, so a double click on the confirm button made two parcels for
  // one customer — the live check found exactly that. The phone and the connection travel inside the
  // row, because the function counts what it is given.
  // The bag, sorted by product before it is sent: the stock function locks one row per line, and two
  // carts holding the same two products in a different order would lock them in opposite orders and
  // wait on each other. One order for every cart means the second cart waits, never deadlocks.
  const ordered = [...pricing.lines].sort((a, b) => String(a.productId).localeCompare(String(b.productId)));
  const orderLines = ordered.map((line) => ({
    product_id: line.productId ?? null,
    variant_id: line.variantId ?? null,
    name: line.name,
    qty: line.qty,
    unit_price: line.unit,
  }));

  // `callOrderPlace` بينادي بمفتاح الخدمة ومعاه `p_visitor => true`: مفتاح الخدمة محتاجينه لأن `0321`
  // منعت `anon`، و`p_visitor` بيرجّع كل حمايات الزائر (السعر من `store_products`، الملكية، الحدود،
  // تصفير الأعمدة الإدارية) — من غيرها أي حد يبعت سعر 1 ويتقبل.
  // مفتاح التكرار للسلة: البصمة على السلة كلها (منتجات مرتّبة + عدد القطع + الرقم + الإجمالي + المحافظة
  // + الكوبون)، فإعادة إرسال نفس السلة بتضرب نفس البصمة.
  const gate = await idempotencyGate({
    header: request.headers.get("x-idempotency-key"),
    workspaceId: store.workspace_id,
    fields: {
      productId: ordered.map((line) => String(line.productId ?? "")).join("+"),
      variantId: null,
      quantity: ordered.reduce((sum, line) => sum + Math.floor(line.qty), 0),
      phone,
      total: pricing.total,
      governorate,
      coupon: coupon?.code ?? null,
    },
    lookup: (ws, key) => sb.rpc("order_by_idempotency", { p_workspace: ws, p_key: key }),
    readOrderNo: (id) => sb.from("landing_orders").select("order_no").eq("id", id).maybeSingle(),
  });
  if (gate.kind === "reused") return fail(422, "idempotency_key_reused", "الطلب ده اتبعت بمفتاح مستخدم قبل كده لطلب تاني — حدّث الصفحة وجرّب تاني.");
  if (gate.kind === "duplicate") {
    return NextResponse.json({ ok: true, duplicate: true, orderId: gate.orderId, number: gate.orderNo, total: pricing.total, discount });
  }
  Object.assign(order, gate.columns);

  const ip = header("cf-connecting-ip") || null;
  const place = async (row: Record<string, unknown>) => callOrderPlace({ row, lines: orderLines, ip });

  // The email column arrives with its own migration. An order must never be lost because a column the
  // customer did not even have to fill is missing, so a call that fails on that column is retried
  // without it.
  let placed = await place({ ...order, ...(email ? { email } : {}) });
  if (placed.error && email && /email/i.test(placed.error.message ?? "")) {
    placed = await place(order);
  }
  const failure = placeFailure(placed);
  if (failure) {
    console.error("cart-order: order not placed", failure.log);
    // النص الخام والكود مع الرد: من غيرهم العطل بيبقى «السيستم مش قادر» ومحدش يعرف السبب.
    // التشخيص للتاجر في اللوج، والعميل بياخد الجملة العربية والكود المفهوم بس.
    // الرد كان بيشيل نص Postgres الخام و`details`/`hint` و`42703` نفسه — يعني العميل يقرا
    // «column … does not exist» بدل «المتجر محتاج تحديث».
    const raw = (placed.error ?? null) as { message?: string; details?: string | null; hint?: string | null; code?: string } | null;
    console.error("cart-order: refusal detail", {
      pgCode: raw?.code ?? null,
      message: raw?.message ?? null,
      details: raw?.details ?? null,
      hint: raw?.hint ?? null,
    });
    return fail(failure.status, failure.code, failure.message);
  }
  const answer = (placed.data ?? null) as PlaceAnswer | null;
  const id = answer?.id ?? null;
  // The number the customer reads back, from the function (`0190`).
  const orderNo = placedNumber(answer, id);
  // A repeated press is the same order: the answer names the order that exists, and nothing below may
  // run twice for it — the coupon would spend a second use and the alert would ring twice.
  const duplicate = answer?.duplicate === true;
  // The lines are written by the same call, in the same transaction. Zero lines back means the order
  // says nothing about what it sold, which is the state this whole change exists to end.
  const itemsError: string | null = (answer?.lines ?? 0) > 0 ? null : "الأوردر اتسجل من غير سطور";
  if (!id) return fail(500, "order_write_failed", "الأوردر ماتسجّلش — جرّب تاني أو كلّمنا على واتساب.");

  // السلة اللي الأوردر جه منها بقت «رجعت أوردر». قبل كده `recovered_order_id` كان عمود بيتقري في
  // `/carts` ومحدش بيكتبه — فلتر «رجعت أوردر» كان فاضي للأبد. الفشل هنا مايوقفش الأوردر: الأوردر
  // اتسجل خلاص، والربط خبر إضافي بيتسجل في اللوج لو ماجاش.
  const cartToken = typeof body.cartToken === "string" ? body.cartToken.trim().slice(0, 64) : "";
  if (!preview && !duplicate && /^[A-Za-z0-9._-]{6,64}$/.test(cartToken)) {
    const linked = await sb.rpc("cart_mark_recovered", {
      p_token: cartToken,
      p_order: id,
      p_workspace: store.workspace_id,
      p_store: store.id,
    });
    if (linked.error) console.error("cart-order: cart not linked to order", linked.error.message, linked.error.details ?? "");
  }

  // The count is not touched here. A trigger on the order rows owns it (`order_stock_apply`), so every
  // path that writes an order — this one, a manual order, an import — subtracts exactly once. This route
  // used to subtract too; with the trigger in place that would have taken two pieces for every one sold,
  // and an order that lost the race used to be cancelled after the shopper had already committed. An
  // order that was accepted is never cancelled for stock: the count stops at zero and the movement is
  // recorded as oversold, which is a number to fix, not a customer to turn away.

  // The confirmation goes out by itself when the shopper left an address. It is best-effort on purpose:
  // a mail provider that is down, or a shop that never connected one, must not cost the shop an order.
  if (id && email) {
    try {
      const brand = (store.body as unknown as { brand?: { name?: string } } | null)?.brand?.name?.trim();
      const composed = orderConfirmationEmail({
        orderNo,
        name,
        bundle: cartSummary(pricing.lines),
        total,
        shipping,
        // The shop's own currency, read the same way the storefront reads it, and the discount the
        // row above was written with — the customer is told the number she paid and what came off it.
        currency: readStoreOptions((store as { body?: { options?: unknown } }).body?.options).currency,
        discount,
        couponCode: coupon?.code ?? null,
        governorate,
        storeName: brand || "المتجر",
      });
      await sendEmail({ to: email, subject: composed.subject, text: composed.text });
    } catch {
      // Nothing to report to the shopper: her order is written, and the merchant can resend from the order.
    }
  }
  // A new order is the one thing a shop owner must hear about without opening the dashboard. Only the
  // facts go over: the order, the name, the governorate and the total. The sentence is composed inside
  // the database function, so nothing a customer types can become the wording of an alert in the
  // merchant's feed.
  if (id) {
    try {
      // The signature the database actually carries. The title is a constant on purpose: the sentence
      // («أوردر #1234 بقيمة 875.50 ج») is composed inside the function from the order number and the
      // total, so no text a customer typed can become the wording of an alert.
      await sb.rpc("notify_new_order", {
        p_ws: store.workspace_id,
        p_title: "أوردر جديد",
        p_body: "",
        p_order_no: orderNo,
        p_total: total,
      });
    } catch {
      // The order is written; a missing alert is a nuisance, not a lost sale.
    }
  }

  if (coupon && id && !duplicate) {
    // `0311`: صف الاستهلاك بيتكتب جوه `order_place` ومعاه `order_id` من الأول — مش من هنا.
    // والعدّاد بيتكتب من عدد الصفوف نفسها، مش `uses_count + 1` على قيمة قديمة (شرحه في `landing/order`).
    const total = await sb.from("coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", coupon.id);
    if (total.error || typeof total.count !== "number") {
      console.error("cart-order: coupon counter not synced", total.error?.message ?? "no count returned", { coupon: coupon.id });
    } else {
      const counted = await sb.from("coupons").update({ uses_count: total.count }).eq("id", coupon.id).select("id");
      if (counted.error || !((counted.data ?? []) as unknown[]).length) {
        console.error("cart-order: coupon counter not written", counted.error?.message ?? "no row returned", { coupon: coupon.id });
      }
    }
  }
  return NextResponse.json({
    ok: true,
    orderId: id,
    number: orderNo ?? (id ? id.slice(0, 8) : null),
    goods: pricing.goods,
    shipping,
    shippingSource: rateSource.source,
    rulesSource: rules.source,
    // حد الشحن المجاني بيطلع للعميل مع الرد: كان بيشوف 50 في السلة وبعدين صفر في المراجعة ومحدش قاله
    // ليه، أو بيضيف حاجة زيادة عشان «يوفّر شحن» وهو واصل الحد أصلًا.
    freeShipping: {
      freeOver: rules.freeOver ?? null,
      applied: freeShip,
      // الناقص لحد الشحن المجاني — بيتحسب بشرط، مش بقص: `Math.max` في الملف ده محجوز للإجمالي،
      // والقاعدة بتمنعه لأنه بيخفي إجمالي سالب بدل ما يبان.
      remaining:
        rules.freeOver !== null && rules.freeOver !== undefined
          ? rules.freeOver > pricing.goods
            ? roundMoney(rules.freeOver - pricing.goods)
            : 0
          : null,
    },
    fee,
    discount,
    total,
    coupon: coupon?.code ?? null,
    lines: pricing.lines.length,
    // True when this press found the order it had already made: the customer is told the same number
    // rather than a second parcel, and the cart can say «وصلنا أوردرك» instead of «اتسجل».
    duplicate,
    // False means the bag was saved as text only and no stock moved: a fact the caller can check.
    items_written: itemsError === null,
    items_error: itemsError,
  });
}
