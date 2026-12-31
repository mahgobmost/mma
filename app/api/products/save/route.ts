// A product a merchant writes herself, instead of one read off a page.
//
// Three verbs: create, update, duplicate. Nothing here trusts a number the screen sends as text — a
// price is a real amount or it is «not stated», and a negative amount is refused rather than stored.
// Every write is read back before it is called saved: the row that answers is the database's, not
// this handler's hope.
//
// Two rules the columns carry, and this route keeps:
//   * an empty price is null, never zero. A product with no price refuses orders, which is the truth;
//     a product silently priced at zero gives its stock away;
//   * `displayed_price` is the number the storefront prints and it outranks `sale_price`, so the two
//     are written together. A merchant who types a sale price and then sees the old number on her own
//     page would be right to stop trusting the screen.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";

export const dynamic = "force-dynamic";

const NAME_MAX = 120;
const COLLECTION_MAX = 40;
const URL_MAX = 800;
const CURRENCY_MAX = 8;
const DESCRIPTION_MAX = 4000;
const IMAGES_MAX = 5;

type StoredRow = {
  id: string;
  name: string;
  price: number | string | null;
  sale_price: number | string | null;
  displayed_price: number | string | null;
  currency: string | null;
  image_url: string | null;
  collection: string | null;
  active: boolean;
  product_url: string | null;
  description: string | null;
  images: unknown;
  low_stock_at: number | string | null;
};

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** «0699» is the same amount as «0699» — a merchant on an Arabic keyboard types digits, not code. */
function latinDigits(value: string): string {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => {
    const code = digit.charCodeAt(0);
    const base = code >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(code - base);
  });
}

/** A price as money: a real amount, or null for «not stated». "bad" is a number we refuse. */
function money(value: unknown): number | null | "bad" {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "number" && typeof value !== "string") return "bad";
  const raw = latinDigits(String(value)).replace(/[,\s]/g, "");
  if (!raw) return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0) return "bad";
  return Math.round(amount * 100) / 100;
}

/** A threshold typed by a person: a whole count of zero or more, or null for «no alert». */
function count(value: unknown): number | null | "bad" {
  if (value === null || value === undefined || value === "") return null;
  const raw = latinDigits(String(value)).trim();
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0 || !Number.isInteger(parsed)) return "bad";
  return parsed;
}

function number(value: number | string | null): number | null {
  if (value === null) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

/** The row as the screen reads it: one shape, whatever verb wrote it. */
function shape(row: StoredRow) {
  return {
    id: row.id,
    name: row.name,
    price: number(row.price),
    salePrice: number(row.sale_price),
    displayedPrice: number(row.displayed_price),
    currency: row.currency,
    imageUrl: row.image_url,
    collection: row.collection,
    active: row.active,
    productUrl: row.product_url,
    description: row.description,
    images: Array.isArray(row.images) ? (row.images as string[]) : [],
    lowStockAt: number(row.low_stock_at),
  };
}

const SELECT = "id,name,price,sale_price,displayed_price,currency,image_url,collection,active,product_url,description,images,low_stock_at";

function fail(status: number, message: string) {
  return NextResponse.json({ ok: false, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "Supabase مش متظبط.");
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "محتاج تسجيل دخول.");

  let body: { action?: string; id?: string; product?: Record<string, unknown> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "الجسم مش JSON.");
  }
  const action =
    body.action === "update" || body.action === "duplicate" || body.action === "delete"
      ? body.action
      : body.action === "create"
        ? "create"
        : null;
  if (!action) return fail(400, "الإجراء مش معروف — create أو update أو duplicate أو delete.");

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // The workspace is the session's, never the body's: a screen cannot post a product into a store
  // that is not hers.
  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return fail(401, "محتاج تسجيل دخول.");
  const member = await sb.from("memberships").select("workspace_id").eq("user_id", who.data.user.id).is("deleted_at", null).limit(1).maybeSingle();
  // The workspace this product is written into comes from this read: a failed read must not become
  // «مفيش مساحة عمل على الحساب ده» — that sentence sends the merchant to create a second shop.
  if (member.error) return fail(500, `مقدرناش نتأكد من مساحة العمل — ${member.error.message}`);
  const workspaceId = (member.data as { workspace_id?: string } | null)?.workspace_id;
  if (!workspaceId) return fail(400, "مفيش مساحة عمل على الحساب ده.");

  // Deleting a product that was ever ordered would leave the old orders describing something the shop
  // can no longer name, so it is archived instead: off the shop, still readable in the history. A product
  // nobody bought is deleted for real — a merchant who typed a name wrong should not carry it forever.
  if (action === "delete") {
    const id = text(body.id, 64);
    if (!id) return fail(400, "مفيش منتج محدد.");
    const orders = await sb.from("landing_orders").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).ilike("bundle", `%${id}%`);
    const used = (orders.count ?? 0) > 0;
    if (used) {
      const archived = await sb.from("store_products").update({ active: false }).eq("id", id).eq("workspace_id", workspaceId).select("id");
      if (archived.error) return fail(400, archived.error.message);
      // An update the policy refuses comes back with no error and no row. Reading the row afterwards is
      // the only way to know it stopped selling instead of hearing «اتوقف عن البيع» about a live product.
      const now = await sb.from("store_products").select("active").eq("id", id).eq("workspace_id", workspaceId).maybeSingle();
      const stillActive = (now.data as { active?: boolean } | null)?.active === true;
      if (stillActive) return fail(409, "المنتج ماتوقفش عن البيع — السيرفر رفض التعديل (صلاحية التعديل ناقصة). الصف زي ما هو.");
      return NextResponse.json({ ok: true, archived: true, message: "المنتج له أوردرات، فاتوقف عن البيع وفضل في سجلك بدل ما يتمسح." });
    }
    const removed = await sb.from("store_products").delete().eq("id", id).eq("workspace_id", workspaceId).select("id");
    if (removed.error) return fail(400, removed.error.message);
    // A delete a policy refuses is not an error the driver reports: it is a delete of zero rows. The
    // handler said «المنتج اتمسح» on that and the product was still in the list after a reload. The row
    // is read back: gone means gone, still there means the delete was refused and the screen must say so.
    if (((removed.data ?? []) as unknown[]).length === 0) {
      const still = await sb.from("store_products").select("id").eq("id", id).eq("workspace_id", workspaceId).maybeSingle();
      if (still.data) {
        return fail(409, "المنتج ماتمسحش — السيرفر رفض الحذف (صلاحية الحذف على store_products ناقصة). الصف لسه موجود زي ما هو.");
      }
    }
    return NextResponse.json({ ok: true, archived: false, message: "المنتج اتمسح." });
  }

  if (action === "duplicate") {
    const id = text(body.id, 64);
    if (!id) return fail(400, "مفيش منتج محدد.");
    const read = await sb.from("store_products").select(SELECT).eq("id", id).maybeSingle();
    if (read.error) return fail(400, read.error.message);
    const source = read.data as StoredRow | null;
    if (!source) return fail(404, "المنتج مش موجود أو مش من حقك تقراه.");
    const copyName = `${source.name} — نسخة`.slice(0, NAME_MAX);
    const inserted = await sb
      .from("store_products")
      .insert({
        workspace_id: workspaceId,
        name: copyName,
        price: source.price,
        sale_price: source.sale_price,
        displayed_price: source.displayed_price,
        currency: source.currency,
        image_url: source.image_url,
        collection: source.collection,
        description: source.description,
        images: Array.isArray(source.images) ? source.images : [],
        low_stock_at: source.low_stock_at,
        // A copy starts hidden: two live rows with the same name and price is a shop selling the
        // same thing twice until someone edits one.
        active: false,
        product_url: source.product_url ?? "",
      })
      .select(SELECT)
      .maybeSingle();
    if (inserted.error) return fail(400, inserted.error.message);
    if (!inserted.data) return fail(403, "مش من حقك تضيف منتج في المتجر ده.");
    return NextResponse.json({ ok: true, product: shape(inserted.data as StoredRow) });
  }

  const input = (body.product ?? {}) as Record<string, unknown>;
  const name = text(input.name, NAME_MAX);
  if (!name) return fail(400, "اسم المنتج مطلوب.");
  const price = money(input.price);
  if (price === "bad") return fail(400, "السعر لازم يكون رقم موجب، أو فاضي لو مش محدّد.");
  const salePrice = money(input.salePrice);
  if (salePrice === "bad") return fail(400, "سعر التخفيض لازم يكون رقم موجب، أو فاضي.");
  const currency = text(input.currency, CURRENCY_MAX) || "ج.م";
  const imageUrl = text(input.imageUrl, URL_MAX);
  const collection = text(input.collection, COLLECTION_MAX);
  const description = text(input.description, DESCRIPTION_MAX);
  // The gallery is a list of links the merchant already uploaded or pasted. Anything that is not a
  // string is dropped instead of stored as «[object Object]» on her product page.
  const images = (Array.isArray(input.images) ? input.images : [])
    .map((item) => text(item, URL_MAX))
    .filter(Boolean)
    .slice(0, IMAGES_MAX);
  const active = input.active !== false;
  // «نبّهيني لما يفضل ٥» — a whole number, or nothing at all. A threshold of zero would mean «alert only
  // when it is already gone», which is a real choice and is kept as typed.
  // The counted quantity, or null when the merchant does not count this product.
  const stockRaw = (body as { product?: { stock?: unknown } }).product?.stock;
  const stockCount = typeof stockRaw === "number" && Number.isFinite(stockRaw) && stockRaw >= 0 ? Math.round(stockRaw) : null;
  const lowStockAt = count(input.lowStockAt);
  if (lowStockAt === "bad") return fail(400, "حد التنبيه لازم يكون عدد صحيح صفر أو أكتر، أو فاضي.");
  // The storefront prints `displayed_price` first, so it is the sale price when there is one and the
  // list price otherwise. Nothing is computed beyond that: the two numbers are the merchant's own.
  const displayed = salePrice !== null ? salePrice : price;

  if (action === "create") {
    const inserted = await sb
      .from("store_products")
      .insert({
        workspace_id: workspaceId,
        name,
        price,
        sale_price: salePrice,
        displayed_price: displayed,
        currency,
        image_url: imageUrl || null,
        collection: collection || null,
        active,
        description: description || null,
        images,
        low_stock_at: lowStockAt,
        // What the shop has counted. Null is «we do not count this product», not zero: a product with
        // no count is sold until the merchant says otherwise.
        stock: stockCount,
        // The column is required by the table; the product's own page is written once its id exists.
        product_url: "",
      })
      .select(SELECT)
      .maybeSingle();
    if (inserted.error) return fail(400, inserted.error.message);
    if (!inserted.data) return fail(403, "مش من حقك تضيف منتج في المتجر ده.");
    const created = inserted.data as StoredRow;

    // The product's page is `/s/<slug>/p/<id>`: the link the merchant can copy without asking where
    // her store lives. No store page yet means no link, not an invented one.
    const page = await sb.from("landing_pages").select("body").eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const slug = text((page.data as { body?: { slug?: unknown } } | null)?.body?.slug, 80);
    let productUrl = "";
    if (slug) {
      productUrl = `/s/${slug}/p/${created.id}`;
      const wrote = await sb.from("store_products").update({ product_url: productUrl }).eq("id", created.id).select("id");
      // A link that did not stick is not worth failing the product over: the row is real either way.
      if (wrote.error) productUrl = "";
    }
    return NextResponse.json({ ok: true, product: shape({ ...created, product_url: productUrl || created.product_url }) });
  }

  // update
  const id = text(body.id, 64);
  if (!id) return fail(400, "مفيش منتج محدد.");
  const read = await sb.from("store_products").select(SELECT).eq("id", id).maybeSingle();
  if (read.error) return fail(400, read.error.message);
  if (!read.data) return fail(404, "المنتج مش موجود أو مش من حقك تعدله.");

  const wrote = await sb
    .from("store_products")
    .update({
      name,
      price,
      sale_price: salePrice,
      displayed_price: displayed,
      currency,
      image_url: imageUrl || null,
      collection: collection || null,
      active,
      description: description || null,
      images,
      low_stock_at: lowStockAt,
      stock: stockCount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select(SELECT);
  if (wrote.error) return fail(400, wrote.error.message);
  if (!((wrote.data ?? []) as unknown[]).length) return fail(403, "مش من حقك تعدّل المنتج ده.");

  const verify = await sb.from("store_products").select(SELECT).eq("id", id).maybeSingle();
  if (verify.error) return fail(400, verify.error.message);
  const stored = verify.data as StoredRow | null;
  if (!stored) return fail(404, "المنتج اختفى بعد الحفظ.");
  if (stored.name !== name || number(stored.price) !== price || number(stored.sale_price) !== salePrice || stored.active !== active) {
    return fail(409, "اللي اتحفظ مش هو اللي اتبعت — التعديل مااتحفظش كامل. جرّبي تاني.");
  }
  return NextResponse.json({ ok: true, product: shape(stored) });
}
