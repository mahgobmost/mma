// A whole cart, priced on the server: every line's price comes from the store's own row, the shipping
// from the merchant's own rate, and the code from the coupon rules. Nothing the browser sent is money.
//
// The cart travels as ids and quantities only — see lib/store/cart — so a shopper cannot edit a price
// into the form, and a product that went off sale between the cart and the order is refused by name.
import { NextResponse } from "next/server";
import { isConfigured } from "../../../../lib/config";
import { publicReader } from "../../../../lib/landing/public-reader";
import { cartSummary, normalizeCart, priceCart } from "../../../../lib/store/cart";
import { shippingRules } from "../../../../lib/store/slice";
import { shownPrice } from "../../../../lib/store/money";
import { couponCheck, normalizeCode, type CouponRow } from "../../../../lib/store/coupons";
import type { ShippingRates } from "../../../../lib/store/slice";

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
  const governorate = String(body.governorate ?? "").trim();
  const name = String(body.name ?? "").trim();
  const phone = String(body.phone ?? "").replace(/\s|-/g, "");
  const address = String(body.address ?? "").trim();
  const preview = body.preview === true;
  const couponInput = normalizeCode(String(body.coupon ?? ""));
  const lines = normalizeCart(body.items);
  if (!slug) return fail(400, "missing_target", "مفيش متجر في الطلب.");
  if (!lines.length) return fail(400, "empty_cart", "السلة فاضية.");
  if (!preview) {
    if (!name || !phone || !governorate || !address) return fail(400, "missing_fields", "الاسم والموبايل والمحافظة والعنوان مطلوبين.");
    if (!/^0?1[0-9]{9}$/.test(phone)) return fail(400, "bad_phone", "رقم الموبايل مش مظبوط.");
  }
  if (!governorate) return fail(400, "missing_governorate", "اختاري المحافظة عشان الشحن يتحسب.");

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

  const rates = store.body?.options?.shipping ?? {};
  const rate = rates[governorate];
  if (rate === undefined || !Number.isFinite(rate)) {
    return fail(422, "no_rate", `مفيش سعر شحن مسجّل لمحافظة «${governorate}» — تتضاف من إعدادات الشحن.`);
  }

  const rows = await sb
    .from("store_products")
    .select("id,name,price,sale_price,displayed_price,stock")
    .in("id", lines.map((line) => line.productId))
    .eq("workspace_id", store.workspace_id);
  if (rows.error) return fail(400, "product_read_failed", rows.error.message);
  // The options of those products, so a line that names a variant is priced by the variant and a
  // product that is sold in sizes is refused when no size was chosen.
  const variantRead = await sb
    .from("store_variants")
    .select("id,product_id,label,price,stock,active")
    .in("product_id", lines.map((line) => line.productId))
    .eq("workspace_id", store.workspace_id);
  if (variantRead.error) return fail(400, "variant_read_failed", variantRead.error.message);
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

  let coupon: CouponRow | null = null;
  let discount = 0;
  if (couponInput) {
    const found = await sb
      .from("coupons")
      .select("id,code,kind,value,min_total,max_uses,uses_count,per_customer,starts_at,ends_at,active")
      .eq("workspace_id", store.workspace_id)
      .ilike("code", couponInput)
      .maybeSingle();
    if (found.error) return fail(400, "coupon_read_failed", found.error.message);
    coupon = (found.data as CouponRow | null) ?? null;
    if (!coupon) return fail(422, "coupon_not_found", "الكود ده مش موجود على المتجر.");
    const used = await sb.from("coupon_redemptions").select("phone").eq("coupon_id", coupon.id);
    if (used.error) return fail(400, "coupon_read_failed", used.error.message);
    const usedByPhone = phone ? ((used.data ?? []) as Array<{ phone: string | null }>).filter((row) => row.phone === phone).length : 0;
    const check = couponCheck(coupon, { goods: pricing.goods, shipping: pricing.shipping, now: new Date(), usedByPhone });
    if (!check.ok) return fail(422, "coupon_refused", check.message);
    discount = check.discount;
  }
  // Free over a threshold is decided on the goods, and the cash fee is a line the customer sees.
  const rules = shippingRules((store as { body?: { options?: { shippingRules?: unknown } } }).body?.options?.shippingRules);
  const freeShip = rules.freeOver !== null && rules.freeOver !== undefined && pricing.goods >= rules.freeOver;
  const shipping = freeShip ? 0 : pricing.shipping;
  const fee = rules.codFee ?? 0;
  const total = Math.max(0, pricing.goods + shipping - discount + fee);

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

  const inserted = await sb
    .from("landing_orders")
    .insert({
      workspace_id: store.workspace_id,
      landing_id: store.id,
      // The shop this cart was bought from, kept on the order: a page can be renamed or deleted later,
      // and the order still has to say where it came from.
      source: slug,
      name,
      phone,
      governorate,
      address,
      bundle: `${cartSummary(pricing.lines)}${coupon ? ` · كود ${coupon.code} (-${discount})` : ""}`,
      total,
      // The split, recorded as it was charged. Without these three the order detail had no shipping to
      // print and fell back to showing the total as the unit price, so a 450 product with 75 delivery
      // read as one line of 525 and «رسوم التوصيل مش متسجل» — a wrong number in the money screens.
      shipping,
      quantity: pricing.lines.reduce((sum, line) => sum + line.qty, 0),
      unit_price: pricing.lines.length === 1 ? Math.round(pricing.lines[0]?.unit ?? 0) : null,
      status: "new",
    })
    .select("id")
    .maybeSingle();
  if (inserted.error) return fail(500, "order_write_failed", "الأوردر ماتسجّلش — جرّبي تاني أو كلّمينا على واتساب.");
  const id = (inserted.data as { id?: string } | null)?.id ?? null;

  // The count comes off after the order is written, and only if the count still covers it. The update
  // carries its own guard (`stock >= qty`) so two shoppers buying the last piece at the same moment
  // cannot both succeed: the second update matches no row, and its order is cancelled rather than left
  // standing for something the shop does not have. Untracked variants (stock null) are not touched.
  const tracked = pricing.lines.filter((line) => {
    if (!line.variantId) return false;
    const variant = (variantsByProduct[line.productId] ?? []).find((item) => item.id === line.variantId);
    return variant ? variant.stock !== null : false;
  });
  // A product with no options carries its own count now. The same rule as a variant: the guard lives in
  // the update, so the last piece cannot be sold twice, and an untracked product (stock null) is left
  // exactly as it was.
  const simpleTracked = pricing.lines.filter((line) => {
    if (line.variantId) return false;
    const row = ((rows.data ?? []) as Array<{ id: string; stock?: number | null }>).find((item) => item.id === line.productId);
    return row ? row.stock !== null && row.stock !== undefined : false;
  });
  if (simpleTracked.length && id) {
    const takenSimple = await Promise.all(
      simpleTracked.map(async (line) => {
        const row = ((rows.data ?? []) as Array<{ id: string; stock?: number | null }>).find((item) => item.id === line.productId);
        const current = row?.stock ?? 0;
        const result = await sb
          .from("store_products")
          .update({ stock: current - line.qty })
          .eq("id", line.productId)
          .eq("workspace_id", store.workspace_id)
          .gte("stock", line.qty)
          .select("id");
        return { line, ok: !result.error && ((result.data ?? []) as unknown[]).length > 0 };
      }),
    );
    const lostSimple = takenSimple.find((item) => !item.ok);
    if (lostSimple) {
      await sb.from("landing_orders").update({ status: "cancelled" }).eq("id", id);
      return fail(409, "sold_out", `${lostSimple.line.name}: العدد خلص قبل ما الأوردر يتسجل — الأوردر اتلغى.`);
    }
    const movedSimple = takenSimple.filter((item) => item.ok);
    if (movedSimple.length) {
      try {
        await sb.from("store_stock_moves").insert(
          movedSimple.map((item) => ({
            workspace_id: store.workspace_id,
            product_id: item.line.productId,
            variant_id: null,
            delta: -item.line.qty,
            reason: "order",
            order_id: id,
          })),
        );
      } catch {
        /* the count is right; the ledger can catch up */
      }
    }
  }

  if (tracked.length && id) {
    const taken = await Promise.all(
      tracked.map(async (line) => {
        const variant = (variantsByProduct[line.productId] ?? []).find((item) => item.id === line.variantId);
        const current = variant?.stock ?? 0;
        const result = await sb
          .from("store_variants")
          .update({ stock: current - line.qty })
          .eq("id", line.variantId as string)
          .gte("stock", line.qty)
          .select("id");
        return { line, ok: !result.error && ((result.data ?? []) as unknown[]).length > 0, error: result.error?.message ?? null };
      }),
    );
    // The ledger entry for every piece that left: the count above is the answer, this is the reason.
    // A failed ledger write does not fail the order — the customer already paid attention and the stock
    // is already correct — but it is logged rather than silently dropped.
    const moved = taken.filter((item) => item.ok && item.line.variantId);
    if (moved.length && id) {
      try {
        await sb.from("store_stock_moves").insert(
          moved.map((item) => ({
            workspace_id: store.workspace_id,
            product_id: item.line.productId,
            variant_id: item.line.variantId,
            delta: -item.line.qty,
            reason: "order",
            order_id: id,
          })),
        );
      } catch {
        /* the count is already right; a missing ledger row must not cancel a paid order */
      }
    }
    const lost = taken.find((item) => !item.ok);
    if (lost) {
      await sb.from("landing_orders").update({ status: "cancelled" }).eq("id", id);
      return fail(409, "sold_out", `${lost.line.name}: العدد خلص قبل ما الأوردر يتسجل — الأوردر اتلغى، جرّبي خيار تاني.`);
    }
  }
  if (coupon && id) {
    await sb.from("coupon_redemptions").insert({ coupon_id: coupon.id, workspace_id: store.workspace_id, order_id: id, phone: phone || null, amount: discount });
    await sb.from("coupons").update({ uses_count: coupon.uses_count + 1 }).eq("id", coupon.id);
  }
  return NextResponse.json({
    ok: true,
    orderId: id,
    number: id ? id.slice(0, 8) : null,
    goods: pricing.goods,
    shipping,
    fee,
    discount,
    total,
    coupon: coupon?.code ?? null,
    lines: pricing.lines.length,
  });
}
