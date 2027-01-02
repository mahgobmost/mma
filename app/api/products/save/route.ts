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
import { clipName } from "@/lib/products/name-length";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { dbRefusal, humanWriteError } from "@/lib/ui/error-text";
import { liveRows } from "@/lib/api/live-rows";
import { shownPrice } from "@/lib/store/money";
import { parseMoney } from "@/lib/store/price";
import { currencyCode } from "./currency";
import { logPriceChanges } from "@/lib/products/price-log";
import { imagesForSave, normalizeImages } from "@/lib/products/images";
import { missingColumn } from "@/lib/products/read-a-product";
import { priceValue, sentField, updateProduct } from "./partial";
import { isObjectBody, NOT_AN_OBJECT } from "../body";
import { cookieWorkspace, resolveWorkspace } from "./workspace";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

const NAME_MAX = 120;
const COLLECTION_MAX = 40;
const URL_MAX = 800;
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
  image_alt: string | null;
  collection: string | null;
  sku: string | null;
  active: boolean;
  product_url: string | null;
  description: string | null;
  images: unknown;
  low_stock_at: number | string | null;
  stock: number | string | null;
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

/**
 * A price as money: a real amount, or null for «not stated». "bad" is a number we refuse.
 * The parsing itself is `parseMoney` — one guard for every numeric field, so a price typed as «1,200»
 * cannot read as 1 here while it reads as 1200 on another screen.
 */
function money(value: unknown): number | null | "bad" {
  return priceValue(value);
}

/** A threshold typed by a person: a whole count of zero or more, or null for «no alert». */
function count(value: unknown): number | null | "bad" {
  if (value === null || value === undefined || value === "") return null;
  const parsed = parseMoney(value);
  if (parsed === null || parsed < 0 || !Number.isInteger(parsed)) return "bad";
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
    imageAlt: row.image_alt ?? null,
    collection: row.collection,
    sku: row.sku,
    active: row.active,
    productUrl: row.product_url,
    description: row.description,
    images: normalizeImages(row.images),
    lowStockAt: number(row.low_stock_at),
    // الكمية اللي اتكتبت فعلًا. الرد كان بيقول كل حاجة إلا هي، فالشاشة بعد الحفظ كانت بتفضل
    // على «غير متتبَّع» لحد ما تعمل reload — والعمود مكتوب ومقروء في القاعدة، ناقص في الرد بس.
    stock: number(row.stock),
  };
}

const SELECT = "id,name,price,sale_price,displayed_price,currency,image_url,image_alt,collection,active,product_url,description,images,low_stock_at,stock,sku";
// The same row plus the soft-delete marker: a product the merchant deleted is read so the answer can say
// so, instead of being written to as if it were on the shelf.
const SELECT_DELETED = `${SELECT},deleted_at`;

/**
 * A refusal that says which box it is about, what arrived in it, and why it was refused — and carries the
 * same three facts as fields so the screen can point at the box instead of asking her to find it. The
 * generic sentence («راجع الخانات») is what a merchant with ten boxes and no hint gets today.
 */
/** The answer for a write aimed at a product the merchant has already deleted. */
function deletedProduct() {
  return NextResponse.json(
    { ok: false, code: "product_deleted", message: "المنتج ده مؤرشف — مش بيتعدّل ولا بيتأرشف. رجّعه من فلتر «المؤرشف» الأول." },
    { status: 409 },
  );
}

function fail(status: number, message: string, field?: { name: string; value: unknown; reason: string }) {
  return NextResponse.json(
    field ? { ok: false, message, field: field.name, value: shown(field.value), reason: field.reason } : { ok: false, message },
    { status },
  );
}

/**
 * A refusal that came from the database: the sentence, plus the database's own facts. The generic line
 * alone is what made «إنشاء منتج» fail with no way to see why — the code and the constraint name are the
 * difference between a guess and a fix.
 */
/**
 * نسخة 800px (`store_products.image_800_url`، ميجريشن `0356`).
 *
 * بتتكتب لوحدها بعد الحفظ الأساسي: منتج بيتحفظ مايفشلش عشان صورة مصغّرة، والعمود ممكن يكون لسه مش
 * متطبق في القاعدة. اللي مبيتكتبش بيتقال في الرد (`imageNote`) — الحفظ بيكمل، والصمت ممنوع.
 */
async function writeSmallCopy(write: () => PromiseLike<{ error: unknown }>): Promise<string | null> {
  const wrote = await write();
  if (!wrote.error) return null;
  return missingColumn(wrote.error)
    ? "الصورة اتحفظت — نسخة 800px ماتسجلتش لأن العمود لسه مش متاح في القاعدة، والهيرو هيستخدم الأصل."
    : "الصورة اتحفظت — نسخة 800px ماتسجلتش، والهيرو هيستخدم الأصل.";
}

function dbFail(status: number, error: unknown) {
  const refusal = dbRefusal(error);
  return NextResponse.json(
    { ok: false, message: refusal.message, code: refusal.code, details: refusal.details, hint: refusal.hint, constraint: refusal.constraint, column: refusal.column },
    { status },
  );
}

/** The value that arrived, short enough to sit inside a sentence. */
function shown(value: unknown): string {
  if (value === undefined) return "مش مبعوتة";
  const raw = typeof value === "string" ? value : (() => { try { return JSON.stringify(value); } catch { return String(value); } })();
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "فاضية";
  return trimmed.length > 40 ? `${trimmed.slice(0, 40)}…` : trimmed;
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "Supabase مش متظبط.");
  const auth = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/products/save");
  if (blocked) return blocked;
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "محتاج تسجيل دخول.");

  let body: { action?: string; id?: string; product?: Record<string, unknown>; workspaceId?: string };
  try {
    const parsed: unknown = await request.json();
    // `null` parses. Reading `body.action` off it throws before this handler can answer, and the caller
    // gets a 500 with nothing in it — so a body that is not an object is refused here, by name.
    if (!isObjectBody(parsed)) return fail(400, NOT_AN_OBJECT);
    body = parsed as typeof body;
  } catch {
    return fail(400, "الجسم مش JSON.");
  }
  const action =
    body.action === "update" || body.action === "duplicate"
      ? body.action
      : body.action === "create"
        ? "create"
        : body.action === "delete" || body.action === "archive"
          ? "archive"
          : body.action === "restore"
            ? "restore"
            : null;
  if (!action) return fail(400, "الإجراء مش معروف — create أو update أو duplicate أو archive أو restore.");

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // Which shop this write lands in. Never «the first membership»: a person in two shops wrote into
  // whichever row came back first, and a viewer passed the same check. The shop is named by the screen,
  // then by the shop the person picked, then — only when there is exactly one — by their single editable
  // shop. Anything else is refused with a question instead of answered with a guess.
  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return fail(401, "محتاج تسجيل دخول.");
  const memberships = await sb.from("memberships").select("workspace_id,role").eq("user_id", who.data.user.id).is("deleted_at", null);
  // A failed read must not become «مفيش مساحة عمل على الحساب ده» — that sentence sends the merchant to
  // create a second shop.
  if (memberships.error) return dbFail(500, memberships.error);
  const resolved = resolveWorkspace({
    explicit: request.headers.get("x-workspace-id") ?? body.workspaceId ?? null,
    cookie: cookieWorkspace(request.headers.get("cookie")),
    memberships: ((memberships.data ?? []) as Array<{ workspace_id?: string | null; role?: string | null }>).map((row) => ({
      workspaceId: String(row.workspace_id ?? ""),
      role: String(row.role ?? ""),
    })),
  });
  if (!resolved.ok) return fail(resolved.status, resolved.message);
  const workspaceId = resolved.workspaceId;

  // A product is archived, never deleted. It has a page, and old orders have to keep saying what they
  // sold; a merchant who typed a name wrong wants it gone from the shop, not gone from the record. So
  // there is one behaviour here, `archive`, and `delete` is only an older name for it.
  if (action === "archive") {
    const id = text(body.id, 64);
    if (!id) return fail(400, "مفيش منتج محدد.");
    // Read before writing: a product that is already stopped does not need archiving, and an update that
    // changes nothing still answers `{ archived: true }` with an untouched `updated_at` — an answer that
    // reads like work was done. The merchant is told it was already stopped instead.
    // Read without the live filter: an already-archived product has to be answered, not hidden behind a
    // 404 that reads like the row is gone.
    const before = await liveRows(
      () => sb.from("store_products").select("active,deleted_at").eq("id", id).eq("workspace_id", workspaceId).maybeSingle(),
      () => sb.from("store_products").select("active").eq("id", id).eq("workspace_id", workspaceId).maybeSingle(),
    );
    if (before.error) return dbFail(400, before.error);
    const current = before.data as { active?: boolean; deleted_at?: string | null } | null;
    if (!current) return fail(404, "المنتج ده مش موجود في مساحتك.");
    if (current.deleted_at) {
      return NextResponse.json({
        ok: true,
        archived: true,
        already: true,
        message: "المنتج مؤرشف أصلًا — تلاقيه في فلتر «المؤرشف» وترجّعه من هناك.",
      });
    }
    // Two different states, two different columns: «موقوف» is a product the merchant will show again
    // (`active = false`), «مؤرشف» is one that left the catalogue (`deleted_at`). Archiving used to set
    // only `active`, so the button did the same thing as «وقّفيه» and nothing ever left the list.
    const wrote = await sb.from("store_products").update({ active: false, deleted_at: new Date().toISOString() }).eq("id", id).eq("workspace_id", workspaceId).select("id");
    if (wrote.error) return fail(400, "المنتج ماتأرشفش — جرّب تاني بعد شوية.");
    // An update a policy refuses comes back with no error and no row, so the row is read afterwards:
    // «اتأرشف» is only true when the database says the row is archived.
    const now = await sb.from("store_products").select("active,deleted_at").eq("id", id).eq("workspace_id", workspaceId).maybeSingle();
    const row = now.data as { active?: boolean; deleted_at?: string | null } | null;
    if (!row) return fail(404, "المنتج ده مش موجود في مساحتك.");
    if (!row.deleted_at) return fail(409, "المنتج ماتأرشفش — جرّب تاني بعد شوية.");
    return NextResponse.json({
      ok: true,
      archived: true,
      message: "المنتج اتأرشف — خرج من المتجر ومن القايمة، وسجله وأوردراته محفوظة. تلاقيه في فلتر «المؤرشف».",
    });
  }

  // Restoring is the way back: the row is still there, and it comes back into the list — stopped, so the
  // merchant decides when it shows in the shop rather than a product reappearing on its own.
  if (action === "restore") {
    const id = text(body.id, 64);
    if (!id) return fail(400, "مفيش منتج محدد.");
    const before = await liveRows(
      () => sb.from("store_products").select("active,deleted_at").eq("id", id).eq("workspace_id", workspaceId).maybeSingle(),
      () => sb.from("store_products").select("active").eq("id", id).eq("workspace_id", workspaceId).maybeSingle(),
    );
    if (before.error) return dbFail(400, before.error);
    const current = before.data as { active?: boolean; deleted_at?: string | null } | null;
    if (!current) return fail(404, "المنتج ده مش موجود في مساحتك.");
    if (!current.deleted_at) {
      return NextResponse.json({ ok: true, restored: true, already: true, message: "المنتج مش مؤرشف — هو في القايمة أصلًا." });
    }
    const wrote = await sb.from("store_products").update({ deleted_at: null }).eq("id", id).eq("workspace_id", workspaceId).select("id");
    if (wrote.error) return fail(400, "المنتج ماترجّعش — جرّب تاني بعد شوية.");
    const now = await sb.from("store_products").select("deleted_at").eq("id", id).eq("workspace_id", workspaceId).maybeSingle();
    const row = now.data as { deleted_at?: string | null } | null;
    if (!row) return fail(404, "المنتج ده مش موجود في مساحتك.");
    if (row.deleted_at) return fail(409, "المنتج ماترجّعش — جرّب تاني بعد شوية.");
    return NextResponse.json({
      ok: true,
      restored: true,
      message: "المنتج رجع للقايمة — لسه موقوف، شغّليه من «شغّليه» لما تكون جاهزة.",
    });
  }

  if (action === "duplicate") {
    const id = text(body.id, 64);
    if (!id) return fail(400, "مفيش منتج محدد.");
    const read = await liveRows(
      () => sb.from("store_products").select(SELECT_DELETED).eq("id", id).eq("workspace_id", workspaceId).is("deleted_at", null).maybeSingle(),
      () => sb.from("store_products").select(SELECT).eq("id", id).eq("workspace_id", workspaceId).maybeSingle(),
    );
    if (read.error) return dbFail(400, read.error);
    const source = read.data as StoredRow | null;
    if (!source) return fail(404, "المنتج مش موجود أو مش من حقك تقراه.");
    if ((source as { deleted_at?: string | null }).deleted_at) return deletedProduct();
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
    if (inserted.error) return dbFail(400, inserted.error);
    if (!inserted.data) return fail(403, "مش من حقك تضيف منتج في المتجر ده.");
    // نسخة منتج: الاسم مش جاي من الفورم، فمفيش قص يقوله.
    return NextResponse.json({ ok: true, nameClipped: false, product: shape(inserted.data as StoredRow) });
  }

  const input = (body.product ?? {}) as Record<string, unknown>;
  // الاسم بيتقص عند 120 — والقص بيتبلّغ في الرد، مش بيسكت.
  const clippedName = clipName(String(input.name ?? ""));
  const name = clippedName.value;
  // A new product needs a name. An update names one only if the screen sent it — and an update that sends
  // an empty name is refused rather than allowed to blank the row.
  if (action === "create" && !name)
    return fail(400, `اسم المنتج مطلوب — الخانة وصلت «${shown(input.name)}».`, { name: "name", value: input.name, reason: "مطلوب" });
  if (action === "update" && sentField(input, "name") && !name)
    return fail(400, `اسم المنتج مطلوب — الخانة وصلت «${shown(input.name)}».`, { name: "name", value: input.name, reason: "مطلوب" });
  const price = money(input.price);
  if (price === "bad")
    return fail(400, `السعر: «${shown(input.price)}» مش رقم موجب — اكتب رقم، أو سيبها فاضية لو السعر مش محدّد.`, { name: "price", value: input.price, reason: "لازم رقم موجب أو فاضي" });
  const salePrice = money(input.salePrice);
  if (salePrice === "bad")
    return fail(400, `سعر التخفيض: «${shown(input.salePrice)}» مش رقم موجب — اكتب رقم، أو سيبها فاضية.`, { name: "salePrice", value: input.salePrice, reason: "لازم رقم موجب أو فاضي" });
  // The column keeps an ISO code; the Arabic label is what the screen prints. Falling back to the label
  // here is what made every create answer 400: the column's check constraint wants three capital letters.
  const currency = currencyCode(input.currency);
  if (currency === "bad")
    return fail(400, `العملة: «${shown(input.currency)}» مش كود عملة — لازم 3 حروف زي EGP أو USD أو SAR.`, { name: "currency", value: input.currency, reason: "كود عملة من 3 حروف" });
  const imageUrl = text(input.imageUrl, URL_MAX);
  // وصف الصورة الأساسية: اللي التاجر كتبه وبس. فاضي = null، والرندر بيرجع لاسم المنتج.
  const imageAlt = text(input.imageAlt, 160);
  // `undefined` = الشاشة مابعتتش النسخة المصغّرة (سيب العمود زي ما هو)، `null` = الصورة اتشالت.
  const smallCopy = sentField(input, "image800Url") ? text(input.image800Url, URL_MAX) || null : undefined;
  const tinyCopy = sentField(input, "image390Url") ? text(input.image390Url, URL_MAX) || null : undefined;
  // الكود: نص حر قصير. مفيش قيد تنسيق — التاجر بيكتب الكود اللي عنده، والفهرس الفريد هو الحارس.
  const sku = text(input.sku, 64);
  const collection = text(input.collection, COLLECTION_MAX);
  const description = text(input.description, DESCRIPTION_MAX);
  // معرض التاجر: كل صورة `{url, alt, decorative}`. النص القديم (رابط لوحده) بيتقري صورة **من غير وصف** —
  // مش وصف مخترع من اسم المنتج. والصورة اللي مالهاش رابط بتسقط بدل ما تتحفظ كـ«[object Object]».
  const images = imagesForSave(input.images, IMAGES_MAX);
  const active = input.active !== false;
  // «نبّهيني لما يفضل 5» — a whole number, or nothing at all. A threshold of zero would mean «alert only
  // when it is already gone», which is a real choice and is kept as typed.
  // The counted quantity, or null when the merchant does not count this product.
  const stockRaw = (body as { product?: { stock?: unknown } }).product?.stock;
  const stockCount = typeof stockRaw === "number" && Number.isFinite(stockRaw) && stockRaw >= 0 ? Math.round(stockRaw) : null;
  const lowStockAt = count(input.lowStockAt);
  if (lowStockAt === "bad")
    return fail(400, `حد التنبيه: «${shown(input.lowStockAt)}» مش عدد صحيح صفر أو أكتر — سيبه فاضي لو مش عايز تنبيه.`, { name: "lowStockAt", value: input.lowStockAt, reason: "لازم عدد صحيح صفر أو أكتر، أو فاضي" });
  // The storefront prints `displayed_price` first, so it has to hold the number the shop actually sells
  // at — the same rule `shownPrice` applies when it charges. Writing the sale price unguarded put a
  // «sale» above the list price into the column the shop prints first: the customer read 800 for a
  // product listed at 700. A sale that is not cheaper is not a sale, so the list price wins.
  const displayed = shownPrice({ price, sale_price: salePrice, displayed_price: null });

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
        image_alt: imageAlt || null,
        collection: collection || null,
        sku: sku || null,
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
    if (inserted.error) return dbFail(400, inserted.error);
    if (!inserted.data) return fail(403, "مش من حقك تضيف منتج في المتجر ده.");
    const created = inserted.data as StoredRow;
    const imageNote = smallCopy === undefined ? null : await writeSmallCopy(() =>
      sb.from("store_products").update({ image_800_url: smallCopy }).eq("id", created.id).eq("workspace_id", workspaceId).select("id"),
    );
    // نسخة ٣٩٠px لسلوت الكارت الصغير: نفس النمط — لو العمود لسه مش متاح، الحفظ بيكمل والملاحظة بتقول.
    if (tinyCopy !== undefined) {
      await writeSmallCopy(() =>
        sb.from("store_products").update({ image_390_url: tinyCopy }).eq("id", created.id).eq("workspace_id", workspaceId).select("id"),
      );
    }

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
    return NextResponse.json({
      ok: true,
      nameClipped: clippedName.clipped,
      ...(imageNote ? { imageNote } : {}),
      product: shape({ ...created, product_url: productUrl || created.product_url }),
    });
  }

  // update
  const id = text(body.id, 64);
  if (!id) return fail(400, "مفيش منتج محدد.");
  const read = await liveRows(
    () => sb.from("store_products").select(SELECT_DELETED).eq("id", id).eq("workspace_id", workspaceId).is("deleted_at", null).maybeSingle(),
    () => sb.from("store_products").select(SELECT).eq("id", id).eq("workspace_id", workspaceId).maybeSingle(),
  );
  if (read.error) return dbFail(400, read.error);
  if (!read.data) return fail(404, "المنتج مش موجود في المتجر اللي بتشتغلي عليه.");
  if ((read.data as { deleted_at?: string | null }).deleted_at) return deletedProduct();

  // Only the fields this payload carried are written. A screen that sends one field — the row's toggle
  // sends `active` and nothing else — moves that field and leaves the description, the gallery, the count
  // and the threshold exactly as the merchant left them. Absent is not null.
  const before = read.data as StoredRow;
  // An option owns the count when the product has options. `store_variants.stock` is what a sale takes
  // from and what the inventory screen writes; this product's own number is then a display total, and a
  // write to it is a second counter that nothing moves. The database refuses such a write (`0204`); this
  // is the same rule before the write, so saving a product that has options keeps working.
  const options = await sb.from("store_variants").select("id", { count: "exact", head: true }).eq("product_id", id);
  if (options.error) return dbFail(400, options.error);
  const hasOptions = (options.count ?? 0) > 0;
  const effectiveStock = hasOptions ? null : stockCount;
  const { patch, expected } = updateProduct(
    // العمود بيخزّن **روابط**: وصف الصورة بيخزن في عمود `image_alt` (الميجريشن `0441`)، مش جوه المصفوفة.
    // كتابة كائنات في `images` كانت هتخلي القارئ القديم يعرض `[object Object]` في مكان الصورة.
    { name, price, salePrice, currency, imageUrl, collection, description, images: images.map((image) => image.url), active, lowStockAt, stock: effectiveStock, sku },
    (key) => sentField(input, key),
    { name: before.name, price: number(before.price), sale_price: number(before.sale_price), active: before.active, stock: number(before.stock), low_stock_at: number(before.low_stock_at) },
    new Date().toISOString(),
  );

  const wrote = await sb.from("store_products").update(patch).eq("id", id).eq("workspace_id", workspaceId).select(SELECT);
  if (wrote.error) return dbFail(400, wrote.error);
  if (!((wrote.data ?? []) as unknown[]).length) return fail(403, "مش من حقك تعدّل المنتج ده.");

  const verify = await sb.from("store_products").select(SELECT).eq("id", id).eq("workspace_id", workspaceId).maybeSingle();
  if (verify.error) return dbFail(400, verify.error);
  const stored = verify.data as StoredRow | null;
  if (!stored) return fail(404, "المنتج اختفى بعد الحفظ.");
  // Read back what this write was supposed to leave behind — not what a fuller payload might have sent.
  if (
    stored.name !== expected.name ||
    number(stored.price) !== expected.price ||
    number(stored.sale_price) !== expected.salePrice ||
    number(stored.displayed_price) !== expected.displayed ||
    stored.active !== expected.active ||
    // The count and the threshold: a save that reports success while the shelf number never moved is the
    // same lie as «اتحفظت» over an empty write.
    number(stored.stock) !== expected.stock ||
    number(stored.low_stock_at) !== expected.lowStockAt
  ) {
    return fail(409, "اللي اتحفظ مش هو اللي اتبعت — التعديل مااتحفظش كامل. جرّبي تاني.");
  }
  // A number that was sent and not written is said out loud. It should never arrive — the form hides the
  // field for a product sold in options — but a screen that did not know would otherwise read «اتعدّل»
  // over a count that was thrown away.
  // سجل السعر: الصف بيتكتب بعد ما القراءة تأكدت إن السعر الجديد هو اللي اتخزن فعلًا — مش بعد
  // «الكتابة رجعت بلا خطأ». الصف اللي سعره مااتغيرش مايتكتبش (الحكم في `price-log`).
  const priceLogged = await logPriceChanges(sb, [
    {
      workspaceId,
      productId: id,
      before: { price: number(before.price), salePrice: number(before.sale_price) },
      after: { price: number(stored.price), salePrice: number(stored.sale_price) },
      currency: (stored as { currency?: string | null }).currency ?? null,
      source: "form",
      changedBy: who.data.user.id,
    },
  ]);
  const stockIgnored = hasOptions && stockCount !== null;
  const imageNote = smallCopy === undefined ? null : await writeSmallCopy(() =>
    sb.from("store_products").update({ image_800_url: smallCopy }).eq("id", id).eq("workspace_id", workspaceId).select("id"),
  );
  if (tinyCopy !== undefined) {
    await writeSmallCopy(() =>
      sb.from("store_products").update({ image_390_url: tinyCopy }).eq("id", id).eq("workspace_id", workspaceId).select("id"),
    );
  }
  return NextResponse.json({ ok: true, nameClipped: clippedName.clipped, ...(imageNote ? { imageNote } : {}), product: shape(stored), stock_ignored: stockIgnored, price_logged: priceLogged });
}
