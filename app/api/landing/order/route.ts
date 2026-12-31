// The order form's endpoint. A form that looks like it works and stores nothing is worse than no
// form, so this writes the order and says plainly when it could not.
//
// The money is not the browser's to decide. `total` is computed here, from the price the published
// page itself lists and the delivery rate the merchant set for that governorate. A number the server
// cannot derive is refused with a reason — an order is never stored with an invented total.
import { NextResponse } from "next/server";
import { isConfigured } from "../../../../lib/config";
import { publicReader } from "../../../../lib/landing/public-reader";
import { recordedRate } from "../../../../lib/orders/shipping";
import { pushNote } from "../../../../lib/push/dispatch";
import { orderThrottle } from "../../../../lib/orders/throttle";
import { hasServiceKey } from "@/lib/landing/public-reader";
import { isEgyptMobile, normalizePhone } from "@/lib/orders/phone";

export const dynamic = "force-dynamic";

type PageFacts = { price?: number; bundles?: Array<{ price?: number }> };
type PageOptions = { shipping?: Record<string, number> };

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
  const orderId = String(body.orderId ?? "").trim();
  // The customer's own note; optional, and kept only as text.
  const notes = String(body.notes ?? "").trim().slice(0, 500);
  const quantityRaw = Number(body.quantity ?? 1);
  const quantity = Number.isFinite(quantityRaw) && quantityRaw >= 1 && quantityRaw <= 99 ? Math.floor(quantityRaw) : 1;
  // What the page showed as the unit price. Not trusted: it has to be one of the page's own prices.
  const postedUnit = Number(body.bundlePrice ?? (body.quantity == null ? body.total : NaN));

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
  if (page.error) return NextResponse.json({ ok: false, code: "page_read_failed", message: page.error.message }, { status: 400 });
  const row = page.data as { workspace_id?: string; body?: { facts?: PageFacts; options?: PageOptions } } | null;
  const workspaceId = row?.workspace_id ?? null;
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
  const rate = recordedRate(row?.body?.options?.shipping ?? null, governorate);
  if (!rate.recorded || rate.price === null) {
    return NextResponse.json(
      { ok: false, code: "no_rate", message: `مش بنوصّل لـ${governorate} دلوقتي — كلّمينا ونجهّزلك الشحن.` },
      { status: 422 },
    );
  }
  // The rate as a number, held in its own const: the narrowing above does not follow the value into the
  // callbacks below, and a `number | null` used in arithmetic is a compile error waiting to happen.
  const shippingPrice = rate.price;

  const listed = [Number(facts.price), ...(facts.bundles ?? []).map((item) => Number(item?.price))]
    .filter((value) => Number.isFinite(value) && value > 0);
  let unit: number | undefined;
  if (Number.isFinite(postedUnit)) {
    unit = listed.find((price) => Math.round(price) === Math.round(postedUnit));
  } else {
    // A page published before the form sent its unit price: it sent the total it had computed. That
    // total is accepted only when exactly one of the page's own prices reproduces it here — the
    // server still derives the number instead of copying the browser's.
    const legacyTotal = Number(body.total);
    if (Number.isFinite(legacyTotal)) {
      const matches = listed.filter((price) => Math.round(price * quantity + shippingPrice) === Math.round(legacyTotal));
      if (matches.length === 1) unit = matches[0];
    }
  }
  if (unit === undefined) {
    return NextResponse.json(
      { ok: false, code: "price_not_listed", message: "الإجمالي المرسل مش ممكن يتطابق مع أي سعر في الصفحة، فمش هسجّل أوردر برقم مخترع." },
      { status: 422 },
    );
  }

  const total = Math.round(unit * quantity + shippingPrice);

  // What the visit itself tells us, so the order's detail page can say where it came from instead of
  // leaving four rows blank. The country and the address come from the edge the request landed on;
  // the referrer is the only honest source for "came from". Nothing here is inferred when the header
  // is absent — the column stays null and the screen says «مش متسجل».
  const header = (name: string) => (request.headers.get(name) ?? "").trim();
  const country = header("cf-ipcountry").toLowerCase();
  const clientIp = header("cf-connecting-ip") || (header("x-forwarded-for").split(",")[0] ?? "").trim();
  let referrerHost = "";
  try {
    const referrer = header("referer");
    if (referrer) referrerHost = new URL(referrer).host;
  } catch {
    referrerHost = "";
  }

  // The limit is counted from the rows, not from memory: a Worker's counter resets with every instance
  // and a bot on a new connection walks past it. `orderThrottle` is the one place that decides.
  // No workspace, nothing to count against: counting on an empty id looks for rows that cannot exist
  // and reports `counted: true` while knowing nothing. The order below already carries the workspace,
  // so this is only the limit's own answer.
  const throttle = workspaceId
    ? await orderThrottle({ sb, workspaceId, phone, ip: clientIp, canCount: hasServiceKey() })
    : { ok: true as const, counted: false };
  if (!throttle.ok) {
    return NextResponse.json({ ok: false, code: "too_many_orders", message: throttle.message }, { status: 429 });
  }
  // Said out loud rather than assumed: without the service key the count sees nothing, and a limit that
  // counts nothing must not be reported as a limit that held.
  if (!throttle.counted) console.warn("[order] throttle could not count: service key missing");

  // No returning clause: reading the row back needs a select policy, and a visitor placing an order
  // has no business reading orders. The insert alone is the proof the order landed.
  // The page's own slug, copied onto the order so the row keeps saying which shop it came from even
  // after the page is edited or deleted. Absent on a page with no slug: the column stays null.
  const sourceSlug = String((row?.body as { slug?: string } | undefined)?.slug ?? "").trim();
  const written = await sb.from("landing_orders").insert({
    ...(orderId ? { id: orderId } : {}),
    landing_id: landingId,
    ...(sourceSlug ? { source: sourceSlug } : {}),
    workspace_id: workspaceId,
    name,
    phone,
    governorate,
    address,
    bundle,
    total,
    ...(notes ? { notes } : {}),
    shipping: Math.round(shippingPrice),
    ...(country ? { ip_country: country } : {}),
    ...(clientIp ? { ip: clientIp } : {}),
    ...(referrerHost ? { session_source: referrerHost } : {}),
    first_seen_at: new Date().toISOString(),
  });
  if (written.error) return NextResponse.json({ ok: false, code: "store_failed", message: written.error.message }, { status: 400 });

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
          pushedState = error instanceof Error ? error.message : "push_failed";
        }
      }
    }
  }
  return NextResponse.json({
    ok: true,
    orderId: orderId || null,
    total,
    shipping: Math.round(shippingPrice),
    notified,
    pushed: pushedState,
    push_counts: pushedCounts,
    ...(workspaceId ? {} : { unscoped: true, message: "الأوردر اتسجل من غير لينك لاندنج معروف، فمش هيظهر في قايمة حد لحد ما يتربط بمشروع." }),
  });
}
