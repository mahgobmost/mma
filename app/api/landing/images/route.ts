// The page's own photos, edited where the merchant already is.
//
// The editor could pick which photo was the hero and how the gallery looked, but it could not add,
// remove, reorder or describe one — so a page made without photos stayed without photos, and the
// publish gate that refused it pointed at a screen where uploading was impossible. This route is the
// missing half: it reads the page's photos and writes them back, and nothing else about the page.
//
// Two rules decide the shape:
//   * the hero is its own field, not position zero. Moving the hero must not mean reordering five
//     photos, and reordering the gallery must not silently change which photo the page leads with.
//   * every other key of `facts` is carried through untouched. These rows are live pages: a write that
//     rebuilt `facts` from what this route knows would delete the price, the bundles and the shipping.
import { requireEditor } from "../../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

/** A page with more than this many photos is a page nobody scrolls; the gallery draws four. */
const MAX_IMAGES = 12;
const MAX_ALT = 200;

type Facts = {
  name?: string;
  images?: unknown;
  imageVariants?: unknown;
  imageAlt?: unknown;
  [key: string]: unknown;
};

type PageRow = { id: string; body?: Record<string, unknown> | null };

function clientFor(token: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function tokenOf(request: Request): string {
  const auth = request.headers.get("authorization") ?? "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
}

const isUrl = (value: unknown): value is string => typeof value === "string" && /^https?:\/\/\S+$/i.test(value.trim());

/** What the page already holds, in the shape the panel draws. An old page simply has fewer keys. */
function readPhotos(body: Record<string, unknown> | null | undefined) {
  const facts = (body?.facts ?? {}) as Facts;
  const images = Array.isArray(facts.images) ? (facts.images as unknown[]).filter(isUrl).map((src) => src.trim()) : [];
  const rawVariants = facts.imageVariants && typeof facts.imageVariants === "object" ? (facts.imageVariants as Record<string, unknown>) : {};
  const rawAlt = facts.imageAlt && typeof facts.imageAlt === "object" ? (facts.imageAlt as Record<string, unknown>) : {};
  const variants: Record<string, { "480"?: string; "800"?: string }> = {};
  const alt: Record<string, string> = {};
  for (const src of images) {
    const entry = rawVariants[src];
    if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      const kept: { "480"?: string; "800"?: string } = {};
      for (const width of ["480", "800"] as const) {
        const value = (entry as Record<string, unknown>)[width];
        if (isUrl(value)) kept[width] = value.trim();
      }
      if (Object.keys(kept).length) variants[src] = kept;
    }
    const text = rawAlt[src];
    if (typeof text === "string" && text.trim()) alt[src] = text.trim().slice(0, MAX_ALT);
  }
  const options = (body?.options ?? {}) as Record<string, unknown>;
  const hero = Number(options.heroImage ?? 0);
  return {
    name: typeof facts.name === "string" ? facts.name : "",
    images,
    variants,
    alt,
    heroImage: Number.isFinite(hero) ? Math.max(0, Math.min(Math.trunc(hero), Math.max(images.length - 1, 0))) : 0,
  };
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "Supabase مش متظبط." }, { status: 500 });
  const token = tokenOf(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });
  const sourceId = (new URL(request.url).searchParams.get("sourceId") ?? "").trim();
  if (!sourceId) return NextResponse.json({ ok: false, code: "missing_source", message: "مفيش صفحة محددة." }, { status: 400 });

  const read = await clientFor(token).from("landing_pages").select("id,body").eq("id", sourceId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  const row = read.data as PageRow | null;
  if (!row) return NextResponse.json({ ok: false, code: "page_not_found", message: "الصفحة مش موجودة أو مش من حقك تشوفها." }, { status: 404 });
  return NextResponse.json({ ok: true, ...readPhotos(row.body) });
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "Supabase مش متظبط." }, { status: 500 });
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/landing/images");
  if (blocked) return blocked;
  const token = tokenOf(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: { sourceId?: string; images?: unknown; variants?: unknown; alt?: unknown; heroImage?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }
  const sourceId = String(body.sourceId ?? "").trim();
  if (!sourceId) return NextResponse.json({ ok: false, code: "missing_source", message: "مفيش صفحة محددة." }, { status: 400 });
  if (!Array.isArray(body.images)) return NextResponse.json({ ok: false, code: "missing_images", message: "مفيش قايمة صور في الطلب." }, { status: 400 });

  const images: string[] = [];
  for (const raw of body.images) {
    if (!isUrl(raw)) continue;
    const src = raw.trim();
    if (!images.includes(src)) images.push(src);
    if (images.length >= MAX_IMAGES) break;
  }

  const sb = clientFor(token);
  const read = await sb.from("landing_pages").select("id,workspace_id,body").eq("id", sourceId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  const row = read.data as PageRow | null;
  if (!row) return NextResponse.json({ ok: false, code: "page_not_found", message: "الصفحة مش موجودة أو مش من حقك تعدّليها." }, { status: 404 });

  // الصور بتتكتب على صفحة متجر: عضو مشاهد مابيغيّرش صورها.
  const allowed = await requireEditor(request, String((row as unknown as { workspace_id?: string }).workspace_id ?? ""));
  if (!allowed.ok) return allowed.response;

  const before = (row.body ?? {}) as Record<string, unknown>;
  const beforeFacts = (before.facts ?? null) as Facts | null;
  // A page with no facts cannot be edited here: the publish route refuses it for the same reason, and
  // inventing a facts object would be inventing the product's price and guarantee.
  if (!beforeFacts || typeof beforeFacts !== "object") {
    return NextResponse.json({ ok: false, code: "no_facts", message: "الصفحة دي مش متولّدة بحقائق منتج — اعملها من «لاندنج جديدة» الأول." }, { status: 409 });
  }

  const variantsIn = body.variants && typeof body.variants === "object" && !Array.isArray(body.variants) ? (body.variants as Record<string, unknown>) : {};
  const altIn = body.alt && typeof body.alt === "object" && !Array.isArray(body.alt) ? (body.alt as Record<string, unknown>) : {};

  const variants: Record<string, { "480"?: string; "800"?: string }> = {};
  const alt: Record<string, string> = {};
  for (const src of images) {
    const rawVariants = variantsIn[src];
    if (rawVariants && typeof rawVariants === "object" && !Array.isArray(rawVariants)) {
      const kept: { "480"?: string; "800"?: string } = {};
      for (const width of ["480", "800"] as const) {
        const value = (rawVariants as Record<string, unknown>)[width];
        if (isUrl(value)) kept[width] = value.trim();
      }
      if (Object.keys(kept).length) variants[src] = kept;
    }
    const text = altIn[src];
    if (typeof text === "string" && text.trim()) alt[src] = text.trim().slice(0, MAX_ALT);
  }

  // Written key by key: a photo the merchant removed takes its copies and its description with it,
  // and every other fact on the page stays exactly as it was.
  const nextFacts: Facts = { ...beforeFacts, images };
  if (Object.keys(variants).length) nextFacts.imageVariants = variants;
  else delete nextFacts.imageVariants;
  if (Object.keys(alt).length) nextFacts.imageAlt = alt;
  else delete nextFacts.imageAlt;

  const beforeOptions = (before.options ?? {}) as Record<string, unknown>;
  const heroWanted = Number(body.heroImage ?? beforeOptions.heroImage ?? 0);
  const heroImage = Number.isFinite(heroWanted) ? Math.max(0, Math.min(Math.trunc(heroWanted), Math.max(images.length - 1, 0))) : 0;
  const nextBody = { ...before, facts: nextFacts, options: { ...beforeOptions, heroImage } };

  const write = await sb.from("landing_pages").update({ body: nextBody }).eq("id", sourceId).select("id,body");
  if (write.error) return NextResponse.json({ ok: false, code: "write_failed", message: humanWriteError(write.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  const stored = ((write.data ?? []) as PageRow[])[0];
  if (!stored) return NextResponse.json({ ok: false, code: "not_writable", message: "مش من حقك تعدّل الصفحة دي — الحفظ اترفض." }, { status: 403 });

  // Read back what the row actually holds: a save that says «اتحفظ» over a value the database refused
  // is the failure this whole route exists to avoid.
  const after = readPhotos(stored.body);
  if (after.images.length !== images.length) {
    return NextResponse.json({ ok: false, code: "write_not_kept", message: "الحفظ ما اتحفظش زي ما اتبعت — جرّب تاني.", ...after }, { status: 502 });
  }
  return NextResponse.json({ ok: true, ...after });
}
