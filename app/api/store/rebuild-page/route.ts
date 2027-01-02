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
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { callerOf, canEditWorkspace, forbiddenEdit } from "../../../../lib/api/workspace-guard";
import { rateLimit } from "@/lib/gateway/route-limit";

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
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/store/rebuild-page");
  if (blocked) return blocked;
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
  if (read.error) return NextResponse.json({ ok: false, message: humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  const row = read.data as PageRow | null;
  if (!row) return NextResponse.json({ ok: false, message: "الصفحة مش موجودة أو مش من حقك." }, { status: 404 });
  // إعادة البناء بتكتب جسم الصفحة كله: عضو مشاهدة مايعملهاش.
  const caller = await callerOf(request);
  if (!caller.ok) return caller.response;
  if (!canEditWorkspace(caller.caller, row.workspace_id)) return forbiddenEdit();

  const before = row.body ?? {};
  const beforeLength = JSON.stringify(before).length;
  if (typeof before.slug === "string" && before.slug) {
    return NextResponse.json({ ok: false, message: "الصفحة دي سليمة — مش هعيد بناء حاجة عليها." }, { status: 409 });
  }

  // Repair means «give the page back the slug it lost». Everything the page already had — the currency,
  // the ad pixels, the shipping rules, the contact details, the copy — is merged, never replaced: this
  // route used to write a fresh `options` with a zero for every governorate, and a zero rate reads as
  // «priced at nothing», so every order in the country shipped free while the screen said «اتصلح».
  const existingOptions = (before.options ?? {}) as Record<string, unknown>;
  const body = {
    ...before,
    slug,
    // The look the page already had. A page that never had one gets Prestige, which is what the
    // screenshots of a fresh store show.
    theme: typeof before.theme === "string" && before.theme ? before.theme : "prestige",
    themeOverrides: (before.themeOverrides ?? {}) as Record<string, unknown>,
    // No brand name is invented here. This route repairs a page that lost its slug; it does not know the
    // merchant's brand, and writing «المتجر» into the facts made that word the store's name on every
    // policy page and in the header.
    facts: (before.facts ?? {}) as Record<string, unknown>,
    options: { ...existingOptions, shipping: (existingOptions.shipping ?? {}) as Record<string, number> },
  };

  const write = await sb.from("landing_pages").update({ body }).eq("id", pageId).select("id,body");
  if (write.error) return NextResponse.json({ ok: false, message: humanWriteError(write.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  if (!(write.data ?? []).length) return NextResponse.json({ ok: false, message: "مش من حقك تعدّل الصفحة دي." }, { status: 403 });

  const verify = await sb.from("landing_pages").select("id,body").eq("id", pageId).maybeSingle();
  if (verify.error) return NextResponse.json({ ok: false, message: `مقدرناش نقرا الصفحة بعد الإصلاح — ${humanError(verify.error, "مقدرناش نكمّل الطلب — جرّب تاني.")}` }, { status: 500 });
  const after = ((verify.data as PageRow | null)?.body ?? {}) as Record<string, unknown>;
  const afterLength = JSON.stringify(after).length;
  if (after.slug !== slug || afterLength <= 42 || afterLength < beforeLength) {
    return NextResponse.json({ ok: false, message: `التحقق فشل: slug=${String(after.slug ?? "NULL")} · طول=${afterLength}` }, { status: 409 });
  }
  return NextResponse.json({ ok: true, slug: after.slug, bodyLength: afterLength, was: beforeLength });
}
