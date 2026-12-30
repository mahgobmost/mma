// A store order: the product's own price, the page's own shipping rate, and a row in the database.
//
// The landing page's order route prices a bundle from a published page's facts. A store has products
// instead, so this route reads the product row and the merchant's shipping rates and computes the
// total here. Nothing the browser sends is trusted as money: a posted price that disagrees with the
// row is refused, and a governorate with no rate is refused with its name.
import { NextResponse } from "next/server";
import { isConfigured } from "../../../../lib/config";
import { publicReader } from "../../../../lib/landing/public-reader";
import { lineTotal, type ShippingRates } from "../../../../lib/store/slice";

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
  const phone = String(body.phone ?? "").replace(/\s|-/g, "");
  const governorate = String(body.governorate ?? "").trim();
  const address = String(body.address ?? "").trim();
  const quantity = Number(body.quantity ?? 1);
  if (!slug || !productId) return fail(400, "missing_target", "مفيش متجر أو منتج في الطلب.");
  if (!name || !phone || !governorate || !address) {
    return fail(400, "missing_fields", "الاسم والموبايل والمحافظة والعنوان مطلوبين.");
  }
  if (!/^0?1[0-9]{9}$/.test(phone)) return fail(400, "bad_phone", "رقم الموبايل مش مظبوط.");

  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (page.error) return fail(400, "store_read_failed", page.error.message);
  const store = page.data as { id: string; workspace_id: string; body?: { options?: { shipping?: ShippingRates } } } | null;
  if (!store) return fail(404, "store_not_found", "المتجر مش موجود.");

  const product = await sb
    .from("store_products")
    .select("id,name,price,currency")
    .eq("id", productId)
    .eq("workspace_id", store.workspace_id)
    .maybeSingle();
  if (product.error) return fail(400, "product_read_failed", product.error.message);
  const row = product.data as { id: string; name: string; price: number | null; currency: string | null } | null;
  if (!row) return fail(404, "product_not_found", "المنتج مش موجود في المتجر ده.");

  const rates = store.body?.options?.shipping ?? {};
  const money = lineTotal(row.price === null ? null : Number(row.price), quantity, rates, governorate);
  if (!money.ok) return fail(money.code === "no_rate" ? 422 : 400, money.code, money.message);

  const inserted = await sb
    .from("landing_orders")
    .insert({
      // The workspace is what every screen filters orders by. A row without it is invisible on the
      // orders page and in the dashboard — the order lands and nobody can see it, which is worse than
      // a refusal the customer can read.
      workspace_id: store.workspace_id,
      landing_id: store.id,
      name,
      phone,
      governorate,
      address,
      bundle: `${row.name} × ${quantity}`,
      total: money.total,
      status: "new",
    })
    .select("id")
    .maybeSingle();
  // A database error is not a sentence for a customer: it is logged in the response code, and the
  // screen says the order did not go through without leaking the schema.
  if (inserted.error) return fail(500, "order_write_failed", "الأوردر ماتسجّلش — جرّبي تاني أو كلّمينا على واتساب.");
  const id = (inserted.data as { id?: string } | null)?.id ?? null;
  return NextResponse.json({
    ok: true,
    orderId: id,
    number: id ? id.slice(0, 8) : null,
    unit: money.unit,
    shipping: money.shipping,
    total: money.total,
    quantity: Math.floor(quantity),
    product: row.name,
  });
}
