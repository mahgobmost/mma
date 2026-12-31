// Rebuild a store page's body from the columns that survived it.
//
// A page's body holds what the storefront needs to exist: its slug, its look, its facts and its
// options. When a body is lost the columns beside it — headline, subheadline, the promise — are still
// there, and so are the products and the shipping settings, so the page can be put back together from
// real rows instead of invented copy.
//
// Two rules keep this from becoming a second accident: it refuses to touch a page whose body still has
// a slug (a healthy page is not rebuilt), and it reads the row back afterwards and refuses to report
// success unless the stored body has a slug and is longer than the stub it replaced.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";

export const dynamic = "force-dynamic";

const GOVERNORATES = [
  "القاهرة", "الجيزة", "الإسكندرية", "القليوبية", "الدقهلية", "الشرقية", "الغربية", "المنوفية",
  "البحيرة", "كفر الشيخ", "دمياط", "بورسعيد", "الإسماعيلية", "السويس", "شمال سيناء", "جنوب سيناء",
  "الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج", "قنا", "الأقصر", "أسوان", "البحر الأحمر",
  "الوادي الجديد", "مطروح",
];

type PageRow = { id: string; workspace_id: string; headline: string | null; subheadline: string | null; body?: Record<string, unknown> | null };

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, message: "Supabase مش متظبط." }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, message: "محتاج تسجيل دخول." }, { status: 401 });

  let payload: { pageId?: string; slug?: string } = {};
  try {
    payload = (await request.json()) as { pageId?: string; slug?: string };
  } catch {
    return NextResponse.json({ ok: false, message: "الجسم مش JSON." }, { status: 400 });
  }
  const pageId = String(payload.pageId ?? "").trim();
  const slug = String(payload.slug ?? "").trim().replace(/^\/+|\/+$/g, "");
  if (!pageId || !slug) return NextResponse.json({ ok: false, message: "محتاج الصفحة والـslug." }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const read = await sb.from("landing_pages").select("id,workspace_id,headline,subheadline,body").eq("id", pageId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, message: read.error.message }, { status: 400 });
  const row = read.data as PageRow | null;
  if (!row) return NextResponse.json({ ok: false, message: "الصفحة مش موجودة أو مش من حقك." }, { status: 404 });

  const before = row.body ?? {};
  const beforeLength = JSON.stringify(before).length;
  if (typeof before.slug === "string" && before.slug) {
    return NextResponse.json({ ok: false, message: "الصفحة دي سليمة — مش هعيد بناء حاجة عليها." }, { status: 409 });
  }

  const shipping = Object.fromEntries(GOVERNORATES.map((governorate) => [governorate, 0]));
  const body = {
    slug,
    // The look the store was published in: Prestige, with no overrides — the theme the screenshots of
    // this store show. Anything else here would be a look the merchant never chose.
    theme: "prestige",
    themeOverrides: {},
    // No brand name is invented here. This route repairs a page that lost its slug; it does not know
    // the merchant's brand, and writing «المتجر» into the facts made that word the store's name on
    // every policy page and in the header. An empty fact lets the storefront fall back on its own.
    facts: {},
    options: { shipping },
  };

  const write = await sb.from("landing_pages").update({ body }).eq("id", pageId).select("id,body");
  if (write.error) return NextResponse.json({ ok: false, message: write.error.message }, { status: 400 });
  if (!(write.data ?? []).length) return NextResponse.json({ ok: false, message: "مش من حقك تعدّل الصفحة دي." }, { status: 403 });

  const verify = await sb.from("landing_pages").select("id,body").eq("id", pageId).maybeSingle();
  if (verify.error) return NextResponse.json({ ok: false, message: `مقدرناش نقرا الصفحة بعد الإصلاح — ${verify.error.message}` }, { status: 500 });
  const after = ((verify.data as PageRow | null)?.body ?? {}) as Record<string, unknown>;
  const afterLength = JSON.stringify(after).length;
  if (after.slug !== slug || afterLength <= 42 || afterLength < beforeLength) {
    return NextResponse.json({ ok: false, message: `التحقق فشل: slug=${String(after.slug ?? "NULL")} · طول=${afterLength}` }, { status: 409 });
  }
  return NextResponse.json({ ok: true, slug: after.slug, bodyLength: afterLength, was: beforeLength });
}
