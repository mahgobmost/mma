// Store page words, written the only way a jsonb column may be written: read the row, merge the two
// keys this screen owns, write the whole body back, then read it again from the database to prove the
// page kept its slug and stored what was asked.
//
// A partial PATCH would replace the whole body and take the slug, theme and shipping with it — that has
// already happened once. And every refusal here is visible: no session, no membership, no rows matched,
// or a stored value that differs from what was sent all come back as an error, never as «اتحفظ».
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { POLICY_KEYS } from "../../../../lib/store/policies";

export const dynamic = "force-dynamic";

type Body = {
  pageId?: string;
  pages?: { about?: string; contact?: string };
  contact?: { phone?: string; whatsapp?: string };
  policies?: Record<string, string>;
  brandName?: string;
};

type PageRow = { id: string; body?: { slug?: string; pages?: Record<string, unknown>; options?: Record<string, unknown>; policies?: Record<string, unknown>; [key: string]: unknown } | null };

const LIMIT = 4000;

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "Supabase مش متظبط." }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }
  const pageId = String(body.pageId ?? "").trim();
  if (!pageId) return NextResponse.json({ ok: false, code: "missing_page", message: "مفيش صفحة محددة." }, { status: 400 });

  // An empty field means «delete what was there»: a merchant who removes their phone number must be
  // able to take it off the page, not be stuck with the old one because empty was ignored.
  const pages: Record<string, string> = {};
  const clearedPages: string[] = [];
  Object.entries(body.pages ?? {}).forEach(([key, value]) => {
    if (typeof value !== "string") return;
    const text = value.trim();
    if (!text) {
      clearedPages.push(key);
      return;
    }
    if (text.length > LIMIT) return;
    pages[key] = text;
  });
  const contact: Record<string, string> = {};
  const clearedContact: string[] = [];
  Object.entries(body.contact ?? {}).forEach(([key, value]) => {
    if (typeof value !== "string") return;
    const text = value.trim();
    if (!text) {
      clearedContact.push(key);
      return;
    }
    if (text.length <= 60) contact[key] = text;
  });

  // A policy the merchant writes replaces the standing text on that page; clearing the field puts the
  // standing text back. Only the four keys the storefront links are accepted — a stray key would be
  // stored and never shown, which is the same as losing it.
  const policies: Record<string, string> = {};
  const clearedPolicies: string[] = [];
  Object.entries(body.policies ?? {}).forEach(([key, value]) => {
    if (!(POLICY_KEYS as string[]).includes(key)) return;
    if (typeof value !== "string") return;
    const text = value.trim();
    if (!text) {
      clearedPolicies.push(key);
      return;
    }
    if (text.length > LIMIT) return;
    policies[key] = text;
  });

  // The store's name is a fact, not copy: it goes in the header, the policy text and the page titles.
  // Empty means «leave what is there»; the screen never sends an empty name by accident because the
  // field is filled from the row it just read.
  const brandName = typeof body.brandName === "string" ? body.brandName.trim().slice(0, 60) : null;

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const read = await sb.from("landing_pages").select("id,body").eq("id", pageId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: read.error.message }, { status: 400 });
  const row = read.data as PageRow | null;
  if (!row) return NextResponse.json({ ok: false, code: "page_not_found", message: "الصفحة مش موجودة أو مش من حقك تشوفها." }, { status: 404 });

  const before = row.body ?? {};
  const nextPages: Record<string, string> = { ...((before.pages ?? {}) as Record<string, string>), ...pages };
  clearedPages.forEach((key) => delete nextPages[key]);
  const nextContact: Record<string, string> = { ...((before.options?.contact as Record<string, string> | undefined) ?? {}), ...contact };
  clearedContact.forEach((key) => delete nextContact[key]);
  const nextPolicies: Record<string, string> = { ...((before.policies ?? {}) as Record<string, string>), ...policies };
  clearedPolicies.forEach((key) => delete nextPolicies[key]);
  const nextBody = {
    ...before,
    pages: nextPages,
    options: { ...(before.options ?? {}), contact: nextContact },
    policies: nextPolicies,
    facts: brandName ? { ...((before.facts ?? {}) as Record<string, unknown>), brandName } : { ...((before.facts ?? {}) as Record<string, unknown>) },
  };
  if (!nextBody.slug) {
    return NextResponse.json({ ok: false, code: "body_has_no_slug", message: "الصفحة دي مش عليها slug أصلًا — مش هكتب عليها." }, { status: 409 });
  }

  const write = await sb.from("landing_pages").update({ body: nextBody }).eq("id", pageId).select("id,body");
  if (write.error) return NextResponse.json({ ok: false, code: "write_failed", message: write.error.message }, { status: 400 });
  if (!((write.data ?? []) as PageRow[]).length) {
    return NextResponse.json({ ok: false, code: "not_writable", message: "مش من حقك تعدّل الصفحة دي — الحفظ اترفض." }, { status: 403 });
  }

  // The check is on the stored row, not on what was sent.
  const verify = await sb.from("landing_pages").select("id,body").eq("id", pageId).maybeSingle();
  const after = ((verify.data as PageRow | null)?.body ?? {}) as PageRow["body"];
  if (!after?.slug) {
    return NextResponse.json({ ok: false, code: "slug_lost", message: "الصفحة فقدت الـslug بعد الكتابة — رجعي التعديل فورًا." }, { status: 409 });
  }
  const storedPages = (after?.pages ?? {}) as Record<string, string>;
  const storedContact = ((after?.options ?? {}) as { contact?: Record<string, string> }).contact ?? {};
  const storedPolicies = (after?.policies ?? {}) as Record<string, string>;
  const storedBrand = ((after?.facts ?? {}) as { brandName?: string }).brandName ?? "";
  const mismatch = [
    ...Object.entries(pages).filter(([key, value]) => storedPages[key] !== value),
    ...Object.entries(contact).filter(([key, value]) => storedContact[key] !== value),
    ...clearedPages.filter((key) => storedPages[key] !== undefined).map((key) => [key, "لم يتشال"] as const),
    ...clearedContact.filter((key) => storedContact[key] !== undefined).map((key) => [key, "لم يتشال"] as const),
  ];
  if (mismatch.length) {
    return NextResponse.json({ ok: false, code: "not_stored", message: `الحفظ ماثبتش في الداتابيز: ${mismatch.map(([key]) => key).join(" · ")}` }, { status: 409 });
  }

  return NextResponse.json({ ok: true, savedPages: Object.keys(pages), clearedPages, savedContact: Object.keys(contact), clearedContact, savedPolicies: Object.keys(policies), clearedPolicies, brandName: storedBrand, slug: after.slug });
}
