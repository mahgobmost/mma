// كتالوج المتجر العام: اللي السلة الدرج بتحتاجه عشان تسعّر من غير ما تثق في العميل.
//
// السلة في المتجر بتحمل ids وكميات بس (`lib/store/cart.ts`)، والأسعار بتتحسب على السيرفر عند الطلب.
// الدرج بيفتح فوق أي صفحة، فمحتاج أسماء وأسعار من غير قراية صفحة كاملة — ومن هنا الإندبوينت ده.
//
// القيود:
// - **منتجات نشطة بس، للمتجر ده بس** (`slug` → workspace)، والحقول: id/name/price/sale/displayed/image
//   و`stock_state` بس. **مفيش `cost`** ولا أي عمود إداري ولا كمية دقيقة ولا أي داتا عميل: العميل يشوف
//   «خلص» أو «آخر قطع» زي ما بيشوف على الكارت، مش رقم مخزون.
// - **حد معدل** ٦٠/دقيقة لكل IP (BucketState محلي، زي بوابة الـAPI: Worker عديم الحالة مايقدرش يوعد
//   بحد مشترك من غير مخزن).
// - **كاش دقيقة** على الحافة: الكتالوج مش بيتغير ثانية بثانية، وصفحة المتجر نفسها بتقراه من نفس المصدر.
// - **السعر النهائي مش هنا**: الأوردر بيتسعّر على السيرفر من صفوفه، فسعر معدّل في المتصفح مايغيّرش جنيه.
import { NextResponse } from "next/server";
import { isConfigured } from "../../../../lib/config";
import { publicReader } from "../../../../lib/landing/public-reader";
import { readSlugPage } from "../../../../lib/store/live-page";
import { take, type BucketState } from "../../../../lib/gateway/rate-limit";
import { stockState, type CatalogItem } from "../../../../lib/store/catalog";
import { shippingRules } from "../../../../lib/store/slice";

export const dynamic = "force-dynamic";

const LIMIT = { limit: 60, windowMs: 60_000 };
const buckets = new Map<string, BucketState>();

type Row = {
  id: string;
  name: string | null;
  price: number | string | null;
  sale_price: number | string | null;
  displayed_price: number | string | null;
  image_url: string | null;
  stock: number | null;
};

function money(value: number | string | null): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const gate = take(buckets.get(ip), LIMIT, Date.now());
  buckets.set(ip, gate.state);
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, code: "rate_limited", message: "طلبات كتير على الكتالوج — استنى لحظة وجرّب تاني." },
      { status: 429, headers: { "retry-after": String(gate.retryAfterSec) } },
    );
  }

  const slug = new URL(request.url).searchParams.get("slug")?.trim() ?? "";
  if (!slug) return NextResponse.json({ ok: false, code: "missing_store" }, { status: 400 });

  const sb = publicReader();
  // نفس قراية الصفحة: المتجر المؤرشف مش متجر، والصف بيدّي الـworkspace.
  const page = await readSlugPage<{
    workspace_id: string;
    body?: { slug?: string; options?: { shippingRules?: unknown; offer?: unknown } };
  }>(sb as never, slug, "workspace_id,body");
  if (!page?.workspace_id) return NextResponse.json({ ok: false, code: "no_store" }, { status: 404 });

  const read = await sb
    .from("store_products")
    .select("id,name,price,sale_price,displayed_price,image_url,stock")
    .eq("workspace_id", page.workspace_id)
    .eq("active", true)
    .is("deleted_at", null)
    .limit(200);

  // عمود مش موجود في الداتا (نسخة قديمة) مش سبب إن السلة تفشل: بنقرا الأعمدة الأساسية ونكمّل.
  const rows = (read.error
    ? ((await sb.from("store_products").select("id,name,price,image_url").eq("workspace_id", page.workspace_id).eq("active", true).limit(200)).data ?? [])
    : (read.data ?? [])) as unknown as Row[];

  const items: CatalogItem[] = rows.map((row) => ({
    id: row.id,
    name: row.name ?? "",
    price: money(row.price),
    sale_price: money(row.sale_price),
    displayed_price: money(row.displayed_price),
    image: row.image_url ?? null,
    stock_state: stockState(row.stock),
  }));

  // قواعد الشحن والعرض من نفس الصفحة اللي المتجر بيرسمها: `freeOver` هو حد الشحن المجاني الحقيقي،
  // و`offer` هي جملة العرض اللي التاجر كتبها (ظهرت في البوب-أب والماركي). مفيش رقم ولا عرض مخترع.
  const rules = shippingRules(page.body?.options?.shippingRules);
  const offer = typeof page.body?.options?.offer === "string" && page.body.options.offer.trim() ? page.body.options.offer.trim().slice(0, 160) : null;

  return NextResponse.json(
    { ok: true, slug, items, free_over: rules.freeOver ?? null, offer },
    { headers: { "cache-control": "public, s-maxage=60", "x-ratelimit-remaining": String(gate.remaining) } },
  );
}
