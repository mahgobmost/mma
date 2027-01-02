// سجل الأخطاء: بيكتب، وبيقرا. ومابيفشلش الطلب اللي جاي منه أبدًا.
//
// الكتابة من المتصفح (خطأ في شاشة) ومن السيرفر (خطأ في راوت). التنقية كلها في `lib/errors/record.ts`
// قبل أي إدراج، والقراءة محصورة بالمساحة عبر RLS — عضو المساحة بيشوف أخطاء مساحته، ومش بيشوف غيرها.
//
// الحد: ٣٠ خطأ في الدقيقة لكل عنوان. السجل بيمتلئ بسرعة لو حصلت حلقة أخطاء، والسقف بيمنع الحلقة من إنها
// تتحوّل لحمل على القاعدة.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { humanWriteError } from "@/lib/ui/error-text";
import { errorEventFor } from "@/lib/errors/record";
import { take, type BucketState } from "@/lib/gateway/rate-limit";

export const dynamic = "force-dynamic";

const LIMIT = { limit: 30, windowMs: 60_000 };
const buckets = new Map<string, BucketState>();
const MAX_BODY = 16 * 1024;

function client(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function bearer(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const gate = take(buckets.get(ip), LIMIT, Date.now());
  buckets.set(ip, gate.state);
  if (!gate.allowed) return new NextResponse(null, { status: 429, headers: { "retry-after": String(gate.retryAfterSec) } });

  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > MAX_BODY) return NextResponse.json({ ok: false, code: "too_large" }, { status: 413 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }

  // المستخدم بيتحقق منه **قبل** بناء الصف: `user_ref` بياخد هويته الموثّقة، مش حاجة الكلاينت بيقولها —
  // وإلا أي حد يكتب خطأ باسم حد تاني ويقراه هو.
  const sb = client(token);
  const me = await sb.auth.getUser();
  if (me.error || !me.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  const event = errorEventFor({
    route: String(body.route ?? ""),
    message: String(body.message ?? ""),
    code: body.code == null ? null : String(body.code),
    sha: body.sha == null ? null : String(body.sha),
    workspaceId: body.workspaceId == null ? null : String(body.workspaceId),
    userRef: me.data.user.id,
    context: typeof body.context === "object" && body.context ? (body.context as Record<string, unknown>) : {},
  });
  if (!event) return NextResponse.json({ ok: false, code: "nothing_to_record" }, { status: 400 });

  // `RETURNING` بيتحكم بسياسة **SELECT** مش INSERT: صف `workspace_id = null` مش مرئي للعضو، فالإدراج
  // كان بينجح والرد بيرجع `42501` — يعني كل خطأ قبل ما المستخدم يبقى عضو في مساحة (الدخول/أول تسجيل)
  // كان بيتبلّع. من غير مساحة مفيش `select()`، والرد بيرجّع `id: null` بصدق.
  const hasWorkspace = Boolean(event.workspace_id);
  const written = hasWorkspace
    ? await sb.from("error_events").insert(event).select("id")
    : await sb.from("error_events").insert(event);
  // السجل مش سبب فشل الطلب الأصلي: لو الكتابة نفسها فشلت، بنقولها في الرد بس.
  if (written.error) {
    return NextResponse.json({ ok: false, code: "error_log_unavailable", message: humanWriteError(written.error, "السجل مش متاح دلوقتي — الخطأ نفسه ماتسجلش.") }, { status: 202 });
  }
  return NextResponse.json({ ok: true, id: hasWorkspace ? (written.data as { id: string }[] | null)?.[0]?.id ?? null : null });
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  const url = new URL(request.url);
  const workspaceId = (url.searchParams.get("workspace") ?? "").trim();
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 200) || 200, 1), 500);

  const sb = client(token);
  const me = await sb.auth.getUser();
  if (me.error || !me.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let query = sb.from("error_events").select("id,route,code,message,sha,at").order("at", { ascending: false }).limit(limit);
  if (workspaceId) query = query.eq("workspace_id", workspaceId);
  const read = await query;
  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanWriteError(read.error, "مقدرناش نقرا السجل دلوقتي — جرّب تاني.") }, { status: 500 });

  const rows = (read.data ?? []) as Array<{ route: string; at: string }>;
  return NextResponse.json(
    {
      ok: true,
      count: rows.length,
      // آخر ساعة: رقم واحد يصلح لتنبيه. مش تقدير — عدّاد على الصفوف اللي رجعت.
      last_hour: rows.filter((row) => Date.parse(row.at) > Date.now() - 3600_000).length,
      rows,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
