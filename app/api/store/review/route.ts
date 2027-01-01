// The review endpoint: a rating is accepted only from someone this shop delivered to.
//
// The rule: no invented rating. So a submission is matched against the shop's own orders — the order
// number and the phone it was placed with, on an order that reached «delivered» — and the product
// has to be named on that order. Anything else is refused with a sentence the customer can act on.
//
// The row is written with the service key, because a customer has no session and the table's own
// policies let nobody insert. The browser never sends a price, a name or a status.
import { NextResponse } from "next/server";
import { liveRows } from "@/lib/api/live-rows";
import { parseMoney } from "@/lib/store/price";
import { isConfigured } from "../../../../lib/config";
import { publicReader, publicWriter } from "../../../../lib/landing/public-reader";
import { reviewName, reviewProblems } from "../../../../lib/store/reviews";

export const dynamic = "force-dynamic";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

const DELIVERED = new Set(["delivered", "تم التسليم", "اتسلّم"]);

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
  const orderNoRaw = String(body.orderNo ?? "").trim().replace(/^#/, "");
  const phone = String(body.phone ?? "").replace(/\s|-/g, "");
  const ratingRaw = parseMoney(body.rating ?? 0) ?? 0;
  const rating = Number.isFinite(ratingRaw) ? Math.round(ratingRaw) : 0;
  const text = String(body.body ?? "").trim().slice(0, 1200);

  if (!slug || !productId) return fail(400, "missing_target", "الصفحة ناقصة بيانات المتجر أو المنتج.");
  const problems = reviewProblems({ rating, body: text, orderNo: orderNoRaw, phone });
  if (problems.length) return fail(400, "invalid_review", problems.join(" "));

  const orderNo = parseMoney(orderNoRaw) ?? NaN;
  if (!Number.isFinite(orderNo) || orderNo <= 0) return fail(400, "bad_order_no", "رقم الأوردر لازم يكون رقم — زي اللي في رسالة التأكيد.");

  const sb = publicReader();

  // The shop, from the slug the storefront is served under.
  const store = await sb
    .from("landing_pages")
    .select("id,workspace_id,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (store.error) return fail(400, "store_read_failed", "مقدرناش نقرا المتجر — جرّب تاني.");
  const shop = store.data as { id: string; workspace_id: string } | null;
  if (!shop) return fail(404, "store_not_found", "المتجر مش موجود.");

  // The product has to belong to this shop.
  const product = await liveRows(
    () =>
      sb
        .from("store_products")
        .select("id,name")
        .eq("id", productId)
        .eq("workspace_id", shop.workspace_id)
        .is("deleted_at", null)
        .maybeSingle(),
    () =>
      sb
        .from("store_products")
        .select("id,name")
        .eq("id", productId)
        .eq("workspace_id", shop.workspace_id)
        .maybeSingle(),
  );
  if (product.error) return fail(400, "product_read_failed", "مقدرناش نقرا المنتج — جرّب تاني.");
  const row = product.data as { id: string; name: string } | null;
  if (!row) return fail(404, "product_not_found", "المنتج مش موجود في المتجر ده.");

  // The order: same shop, same number, same phone, and delivered.
  const order = await sb
    .from("landing_orders")
    .select("id,status,delivered_at,phone,bundle,source,workspace_id")
    .eq("workspace_id", shop.workspace_id)
    .eq("order_no", orderNo)
    .limit(5);
  if (order.error) return fail(400, "order_read_failed", "مقدرناش نتأكد من الأوردر — جرّب تاني.");
  const orders = ((order.data ?? []) as Array<{ id: string; status: string | null; delivered_at: string | null; phone: string | null; bundle: string | null; source: string | null }>);
  const match = orders.find((entry) => (entry.phone ?? "").replace(/\s|-/g, "").endsWith(phone.slice(-9)));
  if (!match) {
    return fail(
      404,
      "order_not_found",
      "مفيش أوردر بالرقم والموبايل دول عندنا. راجع رقم الأوردر من رسالة التأكيد، والموبايل اللي طلبت بيه.",
    );
  }
  const delivered = DELIVERED.has((match.status ?? "").toLowerCase()) || Boolean(match.delivered_at);
  if (!delivered) {
    return fail(409, "not_delivered", "التقييم بيتفتح بعد ما الأوردر يوصل. لسه ما اتسلّمش عندنا.");
  }
  // The product has to be on that order. The order keeps its lines as text, so the check is the
  // product's own name on that text — the same string the customer saw on the page.
  const lines = (match.bundle ?? "").toLowerCase();
  if (row.name && !lines.includes(row.name.trim().toLowerCase())) {
    return fail(409, "product_not_in_order", "الأوردر ده مفيهوش المنتج دا. التقييم بيتكتب على المنتج اللي اشتريته.");
  }

  // الكتابة بمفتاح عام: سياسة `store_reviews_anon_insert` هي اللي بتتحقق إن المتجر منشور وإن الأوردر
  // فيه المنتج ده، وبتولّد الحالة `pending`. بمفتاح الخدمة كل ده بيتخطى — والتقييم كان بيتنشر فورًا،
  // يعني أي حد يكتب أي حاجة على متجر شغّال. النشر قرار صاحب المتجر، من `/reviews`.
  const inserted = await publicWriter()
    .from("store_reviews")
    .insert({
      workspace_id: shop.workspace_id,
      product_id: row.id,
      order_id: match.id,
      customer_name: reviewName(String(body.name ?? "").trim() || "عميل"),
      rating,
      body: text || null,
      status: "pending",
    });
  // مفيش `.select("id")` بعد الإدخال — والسبب بالحرف: `anon` مالوش SELECT على `store_reviews`
  // (0303 منحت **تنفيذ الدوال** بس، مش قراية الجدول)، و`INSERT … RETURNING` بيمرّر الصف المرجوع على
  // سياسة الـSELECT، فأي `.select()` بعد الإدخال بيرجّع 500 **بعد إدخال ناجح**. يعني التقييم بيتسجل
  // والتاجر يشوف «التقييم ماتسجّلش». الإدخال نجاحه = مفيش خطأ، والحارس
  // (`lib/store/a-refused-review-says-why.test.ts`) بيفشل لو رجع `.select()`.
  if (inserted.error) {
    // 23505 is the unique (order_id, product_id): this order already rated this product.
    if (inserted.error.code === "23505") return fail(409, "already_reviewed", "انت قيّمت المنتج ده من الأوردر ده قبل كده.");
    // الرسالة بتاعة القاعدة بتتكتب في اللوج — من غيرها «500» مش بتقول أنهي قيد أو أنهي سياسة رفضت.
    console.error("review: insert failed", {
      code: inserted.error.code,
      message: inserted.error.message,
      details: inserted.error.details,
      hint: inserted.error.hint,
      workspace: shop.workspace_id,
      product: row.id,
      order: match.id,
    });
    if (inserted.error.code === "42501") {
      return fail(403, "review_not_allowed", "التقييم مرفوض: المتجر لازم يكون منشور والأوردر لازم يكون فيه المنتج ده. راجع بيانات الأوردر وجرّب تاني.");
    }
    return fail(500, "review_write_failed", "التقييم ماتسجّلش — جرّب تاني.");
  }
  return NextResponse.json({ ok: true, pending: true });
}
