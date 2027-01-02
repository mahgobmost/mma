// باب المتجر بكلمة سر: ثلاث أفعال على راوت واحد.
//
//   unlock — الزائر بيبعت الكلمة، ولو صح بياخد كوكي موقّع يفتح له المتجر سبعة أيام؛
//   set    — صاحب المتجر (أو محرّر في المساحة) بيحط كلمة جديدة، والباسورد ما بيتخزنش، بيتخزن هاش؛
//   clear  — الباب بيتشال، والمتجر بيرجع مفتوح، وكل كوكي قديم بقى بلا معنى.
//
// الفحص على السيرفر مش في الصفحة: كوكي جافاسكريبت يقدر يزوّره، والتوقيع بمفتاح السيرفر هو اللي
// بيمنع ده. والمحاولات محدودة (خمس في الدقيقة لكل عنوان) لأن كلمة تتخمّن ألف مرة في الدقيقة مش قفل.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { humanWriteError } from "@/lib/ui/error-text";
import { publicReader } from "@/lib/landing/public-reader";
import { rateLimit } from "@/lib/gateway/route-limit";
import { callerOf, canEditWorkspace } from "@/lib/api/workspace-guard";
import { GATE_COOKIE, GATE_DAYS, checkPassword, gateCookieValue, gateSecret, makeGate, passwordProblem, readGate } from "@/lib/storefront/password-gate";

export const dynamic = "force-dynamic";

// No fallback to a public key: the anon key ships in every page, so a visitor could sign their own
// cookie. Without a real secret the gate cannot be turned on at all.
const SECRET = gateSecret();

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

// The shop is read through the storefront's own reader: a plain anonymous client is filtered by the
// page's row policy and answers «المتجر مش موجود» for a shop that is standing there in front of you.
function publicClient() {
  return publicReader() as unknown as ReturnType<typeof createClient>;
}

/** A client that acts as the caller: writes land under their own role, and the policy decides. */
function callerClient(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

async function storeRow(slug: string) {
  const sb = publicClient();
  const read = await sb.from("landing_pages").select("id,workspace_id,body").eq("body->>slug", slug).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (read.error) return { error: read.error } as const;
  const row = read.data as { id: string; workspace_id: string | null; body?: Record<string, unknown> | null } | null;
  return { row } as const;
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "السيرفر مش متظبط.");
  const limited = rateLimit(request, "POST /api/storefront/password");
  if (limited) return limited;

  let body: { action?: string; slug?: string; password?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الجسم مش JSON.");
  }
  const action = String(body.action ?? "").trim();
  const slug = String(body.slug ?? "").trim();
  const password = String(body.password ?? "");
  if (!slug) return fail(400, "missing_slug", "مفيش متجر محدد.");

  const found = await storeRow(slug);
  if ("error" in found) return fail(400, "store_read_failed", humanWriteError(found.error));
  if (!found.row) return fail(404, "store_not_found", "المتجر مش موجود.");
  const row = found.row;

  if (action === "unlock") {
    if (!SECRET) return fail(400, "gate_unavailable", "كلمة السر مش متاحة دلوقتي — السيرفر ناقص مفتاح التوقيع.");
    const gate = readGate(row.body?.options);
    // A shop with no password is open: nothing to unlock, and saying so is better than a cookie for a
    // door that was never locked.
    if (!gate) return fail(400, "gate_off", "المتجر مفتوح — مفيش كلمة سر.");
    if (!(await checkPassword(password, gate))) return fail(403, "wrong_password", "كلمة السر غلط — جرّب تاني.");
    const value = await gateCookieValue(slug, gate, SECRET);
    const response = NextResponse.json({ ok: true, unlocked: true, days: GATE_DAYS });
    response.cookies.set(GATE_COOKIE, value, {
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: `/s/${slug}`,
      maxAge: GATE_DAYS * 24 * 60 * 60,
    });
    return response;
  }

  if (action !== "set" && action !== "clear") return fail(400, "unknown_action", "الفعل مش معروف.");

  // Who may set it: an editor of this shop, with their own token. The row is read first, so the shop
  // being edited is the one the page belongs to and not one named in the request.
  const editor = await callerOf(request);
  if (!editor.ok) return editor.response;
  if (!canEditWorkspace(editor.caller, row.workspace_id)) return fail(403, "read_only", "مش من حقك تعدّل المتجر ده — محتاج صلاحية تعديل.");

  if (action === "set") {
    if (!SECRET) return fail(400, "gate_unavailable", "كلمة السر مش متاحة دلوقتي — السيرفر ناقص مفتاح التوقيع.");
    const problem = passwordProblem(password);
    if (problem) return fail(400, "weak_password", problem);
  }
  const gate = action === "set" ? await makeGate(password) : null;

  const token = (request.headers.get("authorization") ?? "").toLowerCase().startsWith("bearer ")
    ? (request.headers.get("authorization") ?? "").slice(7).trim()
    : "";
  if (!token) return fail(401, "not_authenticated", "محتاج تسجيل دخول.");
  // The write is the caller's own: an anonymous client has no role, and the policy would answer «no rows»
  // for a merchant who is allowed to do this.
  const sb = callerClient(token);
  const currentBody = (row.body ?? {}) as Record<string, unknown>;
  const options = { ...((currentBody.options ?? {}) as Record<string, unknown>) };
  // Only a request that said «clear» may remove the key. Nothing here deletes a value that was not asked
  // for: the page's other options are somebody else's fields, and a save on this screen is not a licence
  // to empty them.
  const gateSent = action === "clear";
  if (gate) options.gate = gate;
  else if (gateSent) delete options.gate;
  const nextBody = { ...currentBody, options };

  // Read the row, merge the one key this route owns, write the whole body back, then read again — a
  // partial write to a jsonb column replaces the value wholesale and takes the slug and the sections
  // with it.
  const wrote = await sb
    .from("landing_pages")
    .update({ body: nextBody })
    .eq("id", row.id)
    .eq("workspace_id", row.workspace_id)
    .select("id");
  if (wrote.error) return fail(400, "gate_write_failed", humanWriteError(wrote.error));
  if (!((wrote.data ?? []) as unknown[]).length) return fail(403, "gate_write_refused", "مش من حقك تعدّل المتجر ده.");

  const verify = await sb.from("landing_pages").select("body").eq("id", row.id).maybeSingle();
  if (verify.error) return fail(400, "gate_read_failed", humanWriteError(verify.error));
  const stored = readGate(((verify.data as { body?: { options?: unknown } } | null)?.body ?? {}).options);
  const landed = gate ? stored !== null && stored.hash === gate.hash : stored === null;
  if (!landed) return fail(409, "gate_not_saved", "الكلمة مااتحفظتش — جرّب تاني.");

  return NextResponse.json({ ok: true, gate: gate ? "on" : "off" });
}
