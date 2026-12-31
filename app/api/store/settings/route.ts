// The shop's own settings — ad pixels and currency — written in one statement.
//
// The screen used to read the page body, merge the two values in the browser and write the whole body
// back. Two tabs, or a merchant saving while the page is being republished, and one write overwrites the
// other: both screens say «اتحفظت» and one of the two settings is gone. `save_store_options` merges into
// the row the database already holds, so there is no window between the read and the write.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { dbRefusal, humanWriteError } from "@/lib/ui/error-text";
import { settingsPatch, shown } from "./patch";

export const dynamic = "force-dynamic";

function bearer(request: Request): string {
  const auth = request.headers.get("authorization") ?? "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "Supabase مش متظبط." }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم لازم يكون كائن JSON." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }

  const pageId = typeof body.pageId === "string" ? body.pageId.trim() : "";
  if (!pageId) {
    return NextResponse.json({ ok: false, code: "missing_page", message: "مفيش صفحة متجر محددة — افتح الإعدادات من المتجر اللي عايز تعدّله." }, { status: 400 });
  }

  const patch = settingsPatch(body);
  if (!patch.ok) {
    return NextResponse.json(
      { ok: false, code: "bad_setting", message: `${patch.field}: «${shown(patch.value)}» مش مقبول — ${patch.reason}.`, field: patch.field, value: shown(patch.value), reason: patch.reason },
      { status: 400 },
    );
  }
  if (!Object.keys(patch.options).length) {
    return NextResponse.json({ ok: false, code: "nothing_to_save", message: "مفيش إعداد اتغيّر — مفيش حاجة تتحفظ." }, { status: 400 });
  }

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // Who may change a shop's pixels and currency: the owner, and the database enforces it on the function.
  // Asking here first is what turns a refused write into a sentence — «مش من حقك» with the role she has,
  // instead of an empty answer she cannot act on.
  const page = await sb.from("landing_pages").select("id,workspace_id,slug:body->>slug").eq("id", pageId).maybeSingle();
  if (page.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanWriteError(page.error) }, { status: 400 });
  const owner = page.data as { id: string; workspace_id: string | null } | null;
  if (!owner?.workspace_id) return NextResponse.json({ ok: false, code: "page_not_found", message: "الصفحة مش موجودة أو مش من حقك تشوفها." }, { status: 404 });
  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });
  const member = await sb
    .from("memberships")
    .select("role")
    .eq("workspace_id", owner.workspace_id)
    .eq("user_id", who.data.user.id)
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (member.error) return NextResponse.json({ ok: false, code: "role_read_failed", message: humanWriteError(member.error, "مقدرناش نتأكد من صلاحيتك.") }, { status: 400 });
  const role = (member.data as { role?: string } | null)?.role ?? "viewer";
  if (role !== "owner") {
    return NextResponse.json(
      {
        ok: false,
        code: "owner_only",
        message: `بيكسل الإعلانات وعملة المتجر بيحتاجوا صلاحية المالك — الحساب ده «${role === "editor" ? "محرر" : role === "viewer" ? "قارئ" : "من غير دور"}». مفيش حاجة اتغيّرت.`,
        changed: false,
      },
      { status: 403 },
    );
  }

  // Which row the storefront actually renders. `/s/<slug>` reads the newest page with that slug, and a shop
  // that ended up with two rows under one slug had its settings written to the older one: the screen said
  // «اتحفظت», the value was in the database, and the storefront never showed it. The write goes to the row
  // the customer sees, and the answer names both ids so a duplicate cannot hide again.
  const slug = String((owner as { slug?: string | null }).slug ?? "").trim();
  let target = pageId;
  let storefrontPageId = pageId;
  if (slug) {
    const newest = await sb
      .from("landing_pages")
      .select("id")
      .eq("workspace_id", owner.workspace_id)
      .eq("body->>slug", slug)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!newest.error && newest.data) {
      storefrontPageId = String((newest.data as { id: string }).id);
      target = storefrontPageId;
    }
  }

  const saved = await sb.rpc("save_store_options", { p_page: target, p_options: patch.options });
  if (saved.error) {
    const refusal = dbRefusal(saved.error, "إعدادات المتجر ماتحفظتش — جرّب تاني.");
    return NextResponse.json(
      { ok: false, code: refusal.code ?? "save_failed", message: refusal.message, details: refusal.details, constraint: refusal.constraint, column: refusal.column },
      { status: 400 },
    );
  }
  // The function answers with the options it wrote. Nothing back means the page is not there or the policy
  // refused the update — and «اتحفظت» over a write that never happened is the bug this route exists to end.
  const options = saved.data as unknown;
  if (options === null || options === undefined) {
    return NextResponse.json(
      { ok: false, code: "not_saved", message: "إعدادات المتجر ماتحفظتش — إما الصفحة مش موجودة أو مش من حقك تعدّلها." },
      { status: 403 },
    );
  }

  // Read the row back: the answer has to be what the database holds, not what this handler asked for.
  const verify = await sb.from("landing_pages").select("id,body").eq("id", target).maybeSingle();
  if (verify.error) {
    return NextResponse.json({ ok: false, code: "verify_failed", message: humanWriteError(verify.error, "الإعدادات اتحفظت بس مقدرناش نتأكد منها — افتح الصفحة تاني.") }, { status: 400 });
  }
  const row = verify.data as { id: string; body?: { options?: unknown } } | null;
  if (!row) return NextResponse.json({ ok: false, code: "not_saved", message: "إعدادات المتجر ماتحفظتش — الصفحة مش موجودة." }, { status: 404 });

  return NextResponse.json({
    ok: true,
    // Both ids, always: the row that was written and the row the storefront renders. Equal in the normal
    // case; different means this shop has two pages under one slug and the older one is a leftover.
    pageId: target,
    requestedPageId: pageId,
    storefrontPageId,
    sameRow: target === pageId,
    options: row.body?.options ?? options,
  });
}
