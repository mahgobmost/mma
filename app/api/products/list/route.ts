// قايمة منتجات المتجر — الرقم اللي بيتقاس عليه.
//
// الاستيراد بيرجع «دخل 115»، ومفيش طريقة تتأكد من الرقم ده غير عدّاد الشاشة: `/api/products` مش
// موجود (404)، ومكانش فيه أي endpoint بيرجّع القايمة. الشاشة اللي بتقول رقم من غير مصدر بتخلي
// التصديق مستحيل، فأي تقرير استيراد بيبقى كلام.
//
// الرد: القايمة + `count` (طول الصفحة) + `total` (المجموع المفلتر كله من القاعدة، مش من الصفحة).
// القراية بالجلسة، ومقيّدة بالمساحة في الاستعلام نفسه — مش في الكود اللي بعده.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { callerOf } from "@/lib/api/workspace-guard";
import { humanError } from "@/lib/ui/error-text";
import { decodeCursor, encodeCursor, readCursorPage } from "@/lib/db/cursor";

export const dynamic = "force-dynamic";

const COLUMNS = "id,name,sku,price,sale_price,currency,stock,collection,active,deleted_at,image_url,created_at";
const MAX_LIMIT = 500;

/**
 * الترقيم بالمفتاح مقفول افتراضيًا (قاعدة الفرع: مفيش تغيير في رد API من غير إعداد صريح).
 * وهو مفتوح: `?cursor=` بيمشي من آخر صف، و`hasMore`/`nextCursor` بيقولوا في مزيد — والعدّ الكلي
 * مايتحسبش إلا لو الطالب طلبه (`?count=exact`).
 */
const CURSOR_PAGINATION = process.env.CURSOR_PAGINATION === "on";

function refuse(code: string, message: string, status: number) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function GET(request: Request) {
  if (!isConfigured) return refuse("not_configured", "قاعدة البيانات مش متظبطة في البيئة.", 500);

  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const asked = String(url.searchParams.get("workspace") ?? request.headers.get("x-workspace-id") ?? "").trim();
  const memberships = guard.caller.workspaceIds ?? [];
  const workspaceId = asked || (memberships.length === 1 ? memberships[0] : "");
  if (!workspaceId) return refuse("workspace_required", "اختار المتجر الأول.", 400);
  if (!memberships.includes(workspaceId)) {
    return NextResponse.json({ ok: false, code: "workspace_forbidden", message: "الصفحة دي مش في مساحة عمل تابعة لحسابك." }, { status: 403 });
  }

  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(url.searchParams.get("limit") ?? 100) || 100));
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0) || 0);
  const withDeleted = url.searchParams.get("include") === "deleted";
  const query = String(url.searchParams.get("q") ?? "").trim();
  const cursor = decodeCursor(url.searchParams.get("cursor"));
  const wantsCount = url.searchParams.get("count") === "exact";

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: request.headers.get("authorization") ?? "" } },
  });

  const itemsOf = (data: Array<Record<string, unknown>> | null) =>
    (data ?? []).map((row) => ({
      id: String(row.id ?? ""),
      name: String(row.name ?? ""),
      sku: row.sku === null || row.sku === undefined ? null : String(row.sku),
      price: row.price === null || row.price === undefined ? null : Number(row.price),
      salePrice: row.sale_price === null || row.sale_price === undefined ? null : Number(row.sale_price),
      currency: row.currency === null || row.currency === undefined ? null : String(row.currency),
      stock: row.stock === null || row.stock === undefined ? null : Number(row.stock),
      collection: row.collection === null || row.collection === undefined ? null : String(row.collection),
      active: Boolean(row.active),
      deletedAt: row.deleted_at === null || row.deleted_at === undefined ? null : String(row.deleted_at),
      imageUrl: row.image_url === null || row.image_url === undefined ? null : String(row.image_url),
    }));

  // المسار بالمفتاح: `(created_at, id)` — الترتيب فريد، فالصفحة الجاية بتبدأ من آخر صف اتقرا بالحرف،
  // وصف بيتزوّد وسط الترقيم مايزحّش الصفحات. العدّ مايتحسبش غير لما الطالب يقول إنه عايزه.
  if (CURSOR_PAGINATION && (cursor || !offset)) {
    const read = await readCursorPage<{ id: string; created_at: string }>({
      column: "created_at",
      direction: "desc",
      cursor,
      limit,
      fetch: (after, take) => {
        let page = sb
          .from("store_products")
          .select(COLUMNS)
          .eq("workspace_id", workspaceId)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false });
        if (!withDeleted) page = page.is("deleted_at", null);
        if (query) page = page.ilike("name", `%${query}%`);
        if (after) page = page.or(after);
        return page.limit(take);
      },
    });
    if (read.error) {
      return refuse("read_failed", humanError({ message: read.error }, "مقدرناش نقرا المنتجات — جرّب تاني."), 500);
    }
    const items = itemsOf(read.rows as unknown as Array<Record<string, unknown>>);
    let total: number | null = null;
    if (wantsCount) {
      let counted = sb.from("store_products").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId);
      if (!withDeleted) counted = counted.is("deleted_at", null);
      if (query) counted = counted.ilike("name", `%${query}%`);
      const exact = await counted;
      total = exact.error ? null : Number(exact.count ?? 0);
    }
    return NextResponse.json({
      ok: true,
      workspace: workspaceId,
      count: items.length,
      // `null` = مش معروف، مش صفر: العدّ مش مدفوع تمنه ومش مخترع.
      total,
      limit,
      hasMore: read.hasMore,
      nextCursor: encodeCursor(read.nextCursor),
      items,
    });
  }

  let read = sb
    .from("store_products")
    .select(COLUMNS, { count: "exact" })
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (!withDeleted) read = read.is("deleted_at", null);
  if (query) read = read.ilike("name", `%${query}%`);

  const rows = await read;
  if (rows.error) {
    return refuse("read_failed", humanError(rows.error, "مقدرناش نقرا المنتجات — جرّب تاني."), 500);
  }

  const items = itemsOf(rows.data as Array<Record<string, unknown>> | null);

  return NextResponse.json({
    ok: true,
    workspace: workspaceId,
    count: items.length,
    // المجموع المفلتر كله من القاعدة. العدّاد اللي بيتصدّق هو ده، مش `count` بتاع الصفحة.
    total: Number(rows.count ?? items.length),
    limit,
    offset,
    items,
  });
}
