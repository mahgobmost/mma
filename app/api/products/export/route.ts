// تصدير المنتجات CSV — الملف اللي بيتعدّل ويرجع يدخل.
//
// الرقم والملف من نفس المصدر: القايمة بتتقرا من `store_products` بترتيب ثابت، والعمود اللي بيطلع هو
// نفس العمود اللي الاستيراد بيقراه (`lib/products/csv-export.ts`). أي عمود زيادة أو اسم مختلف بيخلّي
// الملف المصدَّر يترفض عند الرجوع — وده أسوأ من مفيش تصدير.
//
// القراية بجلسة الطالب (نفس نمط `/api/products/list`)، ومقيّدة بالمساحة في الاستعلام نفسه.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { callerOf } from "@/lib/api/workspace-guard";
import { productsCsv, type ExportProduct } from "@/lib/products/csv-export";

export const dynamic = "force-dynamic";

const COLUMNS = "name,price,sale_price,currency,stock,collection,description,image_url,sku";
const PAGE = 1000;
const MAX_PAGES = 40;

function refuse(code: string, message: string, status: number) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

const num = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));
const str = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));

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
    return refuse("workspace_forbidden", "الصفحة دي مش في مساحة عمل تابعة لحسابك.", 403);
  }

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: request.headers.get("authorization") ?? "" } },
  });

  // الأرشيف مش جزء من الملف: التاجر بيصدّر الرف اللي بيبيع منه. المؤرشف بيرجع من فلتره في الشاشة.
  const rows: ExportProduct[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE;
    const read = await sb
      .from("store_products")
      .select(COLUMNS)
      .eq("workspace_id", workspaceId)
      .is("deleted_at", null)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (read.error) return refuse("read_failed", "مقدرناش نقرا المنتجات — جرّب تاني.", 500);
    const batch = (read.data ?? []) as Array<Record<string, unknown>>;
    for (const row of batch) {
      rows.push({
        name: str(row.name),
        price: num(row.price),
        sale_price: num(row.sale_price),
        currency: str(row.currency),
        stock: num(row.stock),
        collection: str(row.collection),
        description: str(row.description),
        image_url: str(row.image_url),
        sku: str(row.sku),
      });
    }
    // صفحة أقصر من الحجم المطلوب = آخر الصفحات. من غير الفحص ده النداء بيلف على ٤٠ صفحة فاضية.
    if (batch.length < PAGE) break;
  }

  const body = productsCsv(rows);
  return new NextResponse(body, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="products-${new Date().toISOString().slice(0, 10)}.csv"`,
      // الملف بيتغيّر مع كل تعديل منتج — الكاش بيخلي التاجر يصدّر نسخة قديمة وهو فاكرها الجديدة.
      "cache-control": "no-store",
    },
  });
}
