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
import { isValidMetaPixel, isValidTikTokPixel } from "../../../../lib/store/pixels";
import { readSections } from "../../../../lib/store/page-sections";
import { policyMismatch } from "../../../../lib/store/policy-diff";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { callerOf, canEditWorkspace, forbiddenEdit } from "../../../../lib/api/workspace-guard";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

type Body = {
  pageId?: string;
  pages?: { about?: string; contact?: string };
  contact?: { phone?: string; whatsapp?: string };
  policies?: Record<string, string>;
  brandName?: string;
  pixels?: { meta?: string; tiktok?: string };
  /** What the shop promises on a warranty — the merchant's own words, and nothing when she has none. */
  warranty?: string;
  /** The merchant's section order. Sent whole: an order is not something to merge key by key. */
  sections?: unknown;
};

type PageRow = { id: string; workspace_id?: string | null; body?: { slug?: string; pages?: Record<string, unknown>; options?: Record<string, unknown>; policies?: Record<string, unknown>; [key: string]: unknown } | null };

const LIMIT = 4000;

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "Supabase مش متظبط." }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/store/page-content");
  if (blocked) return blocked;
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
  // The warranty line the storefront prints on its trust badge. Empty means «she offers none», which is a
  // real answer: the badge is not drawn, rather than the shop promising a year nobody agreed to.
  const warrantySent = typeof body.warranty === "string";
  const warrantyText = warrantySent ? String(body.warranty ?? "").trim() : "";
  if (warrantySent && warrantyText.length > 60) {
    return NextResponse.json({ ok: false, code: "warranty_too_long", message: "سطر الضمان أطول من 60 حرف — اختصره." }, { status: 400 });
  }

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

  // An ad pixel is a script running where a customer types a phone number, so its id is checked
  // against the provider's own shape before anything is stored. A bad id comes back as an error the
  // merchant can read — silently dropping it would leave them believing a pixel is running.
  const pixelsSent = body.pixels !== undefined;
  const nextPixelsIn: Record<string, string> = {};
  if (pixelsSent) {
    const meta = typeof body.pixels?.meta === "string" ? body.pixels.meta.trim() : "";
    const tiktok = typeof body.pixels?.tiktok === "string" ? body.pixels.tiktok.trim() : "";
    if (meta) {
      if (!isValidMetaPixel(meta)) return NextResponse.json({ ok: false, code: "bad_pixel", message: "معرّف بيكسل ميتا لازم يكون 15 أو 16 رقم." }, { status: 400 });
      nextPixelsIn.meta = meta;
    }
    if (tiktok) {
      if (!isValidTikTokPixel(tiktok)) return NextResponse.json({ ok: false, code: "bad_pixel", message: "معرّف بيكسل تيك توك لازم يكون 20 حرف/رقم لاتيني كبير." }, { status: 400 });
      nextPixelsIn.tiktok = tiktok;
    }
  }

  // The store's name is a fact, not copy: it goes in the header, the policy text and the page titles.
  // Empty means «leave what is there»; the screen never sends an empty name by accident because the
  // field is filled from the row it just read.
  // Sections are an ordered list, so they are replaced whole — merging them by id would keep a
  // section the merchant just deleted. `readSections` is the same reader the shop uses, so what the
  // editor sends is exactly what the storefront can draw: unknown kinds are dropped here, not stored.
  const sectionsSent = body.sections !== undefined;
  const nextSections = sectionsSent ? readSections(body.sections) : [];

  const brandName = typeof body.brandName === "string" ? body.brandName.trim().slice(0, 60) : null;

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const read = await sb.from("landing_pages").select("id,body,workspace_id").eq("id", pageId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  const row = read.data as PageRow | null;
  if (!row) return NextResponse.json({ ok: false, code: "page_not_found", message: "الصفحة مش موجودة أو مش من حقك تشوفها." }, { status: 404 });
  // كلام المتجر وسياساته تعديل: عضو مشاهدة بيقرا الصفحة ومايكتبهاش.
  const caller = await callerOf(request);
  if (!caller.ok) return caller.response;
  if (!canEditWorkspace(caller.caller, row.workspace_id ?? null)) return forbiddenEdit();

  const before = row.body ?? {};
  const nextPages: Record<string, string> = { ...((before.pages ?? {}) as Record<string, string>), ...pages };
  clearedPages.forEach((key) => delete nextPages[key]);
  const nextContact: Record<string, string> = { ...((before.options?.contact as Record<string, string> | undefined) ?? {}), ...contact };
  clearedContact.forEach((key) => delete nextContact[key]);
  const nextPolicies: Record<string, string> = { ...((before.policies ?? {}) as Record<string, string>), ...policies };
  clearedPolicies.forEach((key) => delete nextPolicies[key]);
  const beforePixels = ((before.options?.pixels as Record<string, string> | undefined) ?? {});
  const nextPixels = pixelsSent ? nextPixelsIn : beforePixels;
  const nextOptions: Record<string, unknown> = { ...(before.options ?? {}), contact: nextContact };
  // Pixels belong to the settings screen. This route used to delete them whenever the editor's own pixel
  // boxes were empty — and they are empty on this screen, so a section save wiped the ids the merchant had
  // just stored. An empty object in the row is the scar of that: `options.pixels` was `{}` on every page.
  // Nothing here removes a pixel; only a caller that actually sends ids changes them.
  if (Object.keys(nextPixels).length) nextOptions.pixels = nextPixels;
  if (warrantySent) {
    if (warrantyText) nextOptions.warranty = warrantyText;
    else delete nextOptions.warranty;
  }
  const nextBody = {
    ...before,
    pages: nextPages,
    options: nextOptions,
    policies: nextPolicies,
    facts: brandName ? { ...((before.facts ?? {}) as Record<string, unknown>), brandName } : { ...((before.facts ?? {}) as Record<string, unknown>) },
  } as Record<string, unknown>;
  if (sectionsSent) {
    if (nextSections.length) nextBody.sections = nextSections;
    else delete nextBody.sections;
  }
  if (!nextBody.slug) {
    return NextResponse.json({ ok: false, code: "body_has_no_slug", message: "الصفحة دي مش عليها slug أصلًا — مش هكتب عليها." }, { status: 409 });
  }

  const write = await sb.from("landing_pages").update({ body: nextBody }).eq("id", pageId).select("id,body");
  if (write.error) return NextResponse.json({ ok: false, code: "write_failed", message: humanWriteError(write.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  if (!((write.data ?? []) as PageRow[]).length) {
    return NextResponse.json({ ok: false, code: "not_writable", message: "مش من حقك تعدّل الصفحة دي — الحفظ اترفض." }, { status: 403 });
  }

  // The check is on the stored row, not on what was sent.
  const verify = await sb.from("landing_pages").select("id,body").eq("id", pageId).maybeSingle();
  if (verify.error) {
    return NextResponse.json({ ok: false, code: "verify_failed", message: "الحفظ اتبعت بس مقدرناش نتأكد منه — راجع الصفحة بعد لحظة، واللي كتبته محفوظ." }, { status: 400 });
  }
  const after = ((verify.data as PageRow | null)?.body ?? {}) as PageRow["body"];
  if (!after?.slug) {
    return NextResponse.json({ ok: false, code: "slug_lost", message: "الصفحة فقدت الـslug بعد الكتابة — رجعي التعديل فورًا." }, { status: 409 });
  }
  const storedPages = (after?.pages ?? {}) as Record<string, string>;
  const storedContact = ((after?.options ?? {}) as { contact?: Record<string, string> }).contact ?? {};
  const storedPolicies = (after?.policies ?? {}) as Record<string, string>;
  const storedBrand = ((after?.facts ?? {}) as { brandName?: string }).brandName ?? "";
  const storedPixels = (((after?.options ?? {}) as { pixels?: Record<string, string> }).pixels ?? {});
  const storedSections = after?.sections;
  const storedWarranty = String(((after?.options ?? {}) as { warranty?: string }).warranty ?? "").trim();
  const sectionsMatch = !sectionsSent || JSON.stringify(readSections(storedSections)) === JSON.stringify(nextSections);
  const mismatch = [
    ...Object.entries(pages).filter(([key, value]) => storedPages[key] !== value),
    ...Object.entries(contact).filter(([key, value]) => storedContact[key] !== value),
    ...clearedPages.filter((key) => storedPages[key] !== undefined).map((key) => [key, "لم يتشال"] as const),
    ...clearedContact.filter((key) => storedContact[key] !== undefined).map((key) => [key, "لم يتشال"] as const),
    ...(pixelsSent
      ? [
          ...Object.entries(nextPixels).filter(([key, value]) => storedPixels[key] !== value),
          ...["meta", "tiktok"].filter((key) => !nextPixels[key] && storedPixels[key] !== undefined).map((key) => [key, "لم يتشال"] as const),
        ]
      : []),
    // Policies were read back and never compared: a write the database refused said «اتحفظ» while the
    // page kept the old sentence.
    ...policyMismatch(policies, storedPolicies, clearedPolicies).map((key) => [key, "السياسة ماتحفظتش"] as const),
    // Read back like everything else: a warranty the row did not keep would leave the badge drawn on a
    // promise the shop cannot make.
    ...(warrantySent && storedWarranty !== warrantyText ? [["warranty", "الضمان ماتحفظش"] as const] : []),
  ];
  if (!sectionsMatch) mismatch.push(["sections", "الترتيب ماتحفظش"] as const);
  if (mismatch.length) {
    return NextResponse.json({ ok: false, code: "not_stored", message: `الحفظ ماثبتش في الداتابيز: ${mismatch.map(([key]) => key).join(" · ")}` }, { status: 409 });
  }

  return NextResponse.json({ ok: true, savedPages: Object.keys(pages), clearedPages, savedContact: Object.keys(contact), clearedContact, savedPolicies: Object.keys(policies), clearedPolicies, brandName: storedBrand, pixels: storedPixels, warranty: storedWarranty, sections: readSections(storedSections), slug: after.slug });
}
