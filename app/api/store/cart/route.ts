// A cart the shop can see, written while the shopper is still shopping.
//
// The browser owns the cart, so this route accepts what only the browser can know: a token it made up,
// the lines (product id, option id, quantity — never a price), and the phone once she types it at
// checkout. The server prices nothing here and trusts nothing: a cart is a lead, and the order is the
// money. Every write is keyed by (workspace, token), so a refresh updates one row instead of adding a
// second cart for the same shopper.
//
// Why there is no anonymous read of a cart: the policy that lets a shopper write before she has an
// identity cannot also check that she is reading her own row, so an anonymous select would let anyone
// holding the store's key list every cart and every phone in it. The shop reads its carts with its own
// session; the browser already has its cart in localStorage.
import { NextResponse } from "next/server";
import { isConfigured } from "../../../../lib/config";
import { publicReader } from "../../../../lib/landing/public-reader";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

const TOKEN_MAX = 64;
const MAX_LINES = 20;
const PHONE_MAX = 20;

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

/** What a line may carry: ids and a count. A price from the browser is dropped, not stored. */
function cleanLines(raw: unknown): Array<{ productId: string; variantId: string | null; qty: number }> {
  if (!Array.isArray(raw)) return [];
  const lines: Array<{ productId: string; variantId: string | null; qty: number }> = [];
  for (const entry of raw.slice(0, MAX_LINES)) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as { productId?: unknown; variantId?: unknown; qty?: unknown };
    const productId = typeof item.productId === "string" ? item.productId.trim() : "";
    if (!productId) continue;
    const qty = Number(item.qty);
    if (!Number.isFinite(qty) || qty < 1) continue;
    const variantId = typeof item.variantId === "string" && item.variantId.trim() ? item.variantId.trim() : null;
    lines.push({ productId, variantId, qty: Math.min(99, Math.floor(qty)) });
  }
  return lines;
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
  const token = String(body.token ?? "").trim().slice(0, TOKEN_MAX);
  if (!slug) return fail(400, "missing_store", "مفيش متجر في الطلب.");
  if (!token) return fail(400, "missing_token", "مفيش توكن للسلة.");

  // «بدأت الدفع»: العميلة وصلت لخطوة البيانات. الحقيقة دي ليها دالة صغيرة لوحدها، لأن زيادة بارامتر
  // على `cart_update` بتعمل نسخة تانية من الدالة ونداء الستة بارامترات بيبقى غامض.
  const checkoutStarted = body.checkoutStarted === true;
  const lines = cleanLines(body.lines);
  const rawPhone = String(body.phone ?? "").replace(/[\s-]/g, "").slice(0, PHONE_MAX);
  const phone = /^0?1[0-9]{9}$/.test(rawPhone) ? rawPhone : null;

  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (page.error) return fail(400, "store_read_failed", humanError(page.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  const store = page.data as { id: string; workspace_id: string } | null;
  if (!store) return fail(404, "store_not_found", "المتجر مش موجود.");

  // The write goes through the database's own function, not a table update.
  //
  // An anonymous shopper has insert and update on store_carts but no read: an update that has to find
  // the row first cannot work without seeing it, and granting read would let one browser list every
  // shop's carts. `cart_update` is security definer and keyed by the token, so it writes exactly the row
  // the browser already owns and nothing else.
  //
  // The subtotal is not sent at all: the browser's number is not money this shop has agreed to, the column
  // that used to hold it is gone (`0195`), and the function keeps the parameter only so this call does not
  // change shape. Sending `null` into a parameter nobody reads is the kind of line the next person copies.
  const write = await sb.rpc("cart_update", {
    p_token: token,
    p_lines: lines,
    p_phone: phone ?? null,
    p_workspace: store.workspace_id,
    p_store: store.id,
  });
  // The database's own sentence is English and about a function signature; the shopper gets a sentence she
  // can act on, and the reason stays in the log. This is the route that answered
  // «Could not find the function public.cart_update(...)» to a person browsing a shop.
  if (write.error) {
    console.error("store/cart: cart not written", write.error.message, write.error.details ?? "");
    return fail(400, "cart_write_failed", "السلة ماتحفظتش دلوقتي — جرّب تاني، ولو اتكرر كلّمنا.");
  }
  // بعد ما الصف اتكتب: أول لحظة دفع. فشلها مش فشل السلة — السلة اتحفظت، والخبر الناقص مش سبب
  // يمنع عميلة من الشراء، فبيتسجل في اللوج وبيتكمل.
  if (checkoutStarted) {
    const started = await sb.rpc("cart_checkout_started", { p_token: token, p_workspace: store.workspace_id, p_store: store.id });
    if (started.error) console.error("store/cart: checkout start not written", started.error.message, started.error.details ?? "");
  }
  return NextResponse.json({ ok: true, lines: lines.length, phone: Boolean(phone), checkoutStarted });
}
