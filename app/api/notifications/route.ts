// The notifications a person sees, and which of them she has read.
//
// Every notification belongs to a workspace and to nobody in particular: the whole team sees the same
// «الطلب خلص». «مقروء» is not a property of the notification — it is a fact about one person and one
// notification, so it lives in `notification_reads` (0185), one row per pair. Reading it off the row
// itself meant the first person to open it marked it read for everyone, and a viewer could not mark her
// own at all.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { humanWriteError } from "@/lib/ui/error-text";
import { activeWorkspaceFor } from "@/lib/workspaces/server";
import { personalOrWorkspace } from "@/lib/notifications/audience";

export const dynamic = "force-dynamic";

const LIMIT = 50;

function bearer(request: Request): string {
  const auth = request.headers.get("authorization") ?? "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "Supabase مش متظبط." }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const me = await sb.auth.getUser();
  if (me.error || !me.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "الجلسة مش صالحة." }, { status: 401 });
  const userId = me.data.user.id;

  // The workspace first, the limit second. Without the filter the fifty rows were the fifty newest of every
  // workspace the caller belongs to: a busy workspace pushed another one's notifications off the page, so the
  // screen said «١٠٠ إشعار» over a list that could never show them, and the rest were simply lost.
  const workspace = await activeWorkspaceFor(request, sb);
  if (workspace.error) return NextResponse.json({ ok: false, code: "workspace_read_failed", message: "مقدرناش نقرا مساحة العمل — جرّب تحديث الصفحة." }, { status: 400 });
  if (!workspace.id) return NextResponse.json({ ok: true, notifications: [], unread: 0, note: "حسابك مش مربوط بمساحة عمل." });

  const rows = await sb
    .from("notifications")
    .select("id,workspace_id,user_id,event,title,body,status,created_at")
    .eq("workspace_id", workspace.id)
    // نفس قاعدة الشاشة: إشعارات المتجر + إشعاراتي أنا. الـAPI ده هو اللي بيغذّي الجرس والعدّاد، وكان
    // بيرجّع كل صفوف المساحة — يعني إشعار موجّه لشخص معيّن كان بيوصل لكل الفريق.
    .or(personalOrWorkspace(userId))
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (rows.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanWriteError(rows.error, "الإشعارات ماتقروش — جرّب تحديث الصفحة.") }, { status: 400 });

  const list = (rows.data ?? []) as Array<{ id: string }>;
  // One read for the page's own notifications, not one per row: fifty round trips is a screen that hangs.
  let readIds = new Set<string>();
  if (list.length) {
    const reads = await sb.from("notification_reads").select("notification_id").eq("user_id", userId).in("notification_id", list.map((row) => row.id));
    // A database without 0185 answers with an error here; the list still loads, unread, instead of failing.
    if (!reads.error) readIds = new Set(((reads.data ?? []) as Array<{ notification_id: string }>).map((row) => row.notification_id));
  }

  // العدّاد مش من الصفحة: الرقم كان سقف `LIMIT 50`، فمساحة فيها 77 غير مقروء كانت بتقول «50».
  // العدّ = استعلامين `count` بنفس شرط القراية (الإشعارات اللي المفروض أشوفها، ونصيبها المقروء)،
  // والصيغة دي **مقاسة على الحي**: 77 على مساحة `12fbf74b`، وبعد تعليم واحد مقروء 76.
  const [totalCount, readCount] = await Promise.all([
    sb
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspace.id)
      .or(personalOrWorkspace(userId)),
    // `!inner` إجباري: من غيره PostgREST بيرجّع صفوف القراءة بعلاقة فاضية والعدد يطلع أكبر من الحقيقي.
    sb
      .from("notification_reads")
      .select("notification_id,notifications!inner(id)", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("notifications.workspace_id", workspace.id)
      .or(personalOrWorkspace(userId), { referencedTable: "notifications" }),
  ]);
  // العدّاد الدقيق لو الاستعلامين رجعوا. لو واحد فيهم وقع، الرقم اللي بيرجع هو **أرضية من الصفحة**
  // ومعلَّم عليها (`unreadExact: false`) — رقم أقل من الحقيقة ومعلوم، مش رقم مخترع.
  const exact = !totalCount.error && !readCount.error;
  if (!exact) console.error(`notifications: unread_count_failed: ${totalCount.error?.message ?? readCount.error?.message ?? ""}`);
  const pageUnread = list.filter((row) => !readIds.has((row as { id: string }).id)).length;
  const unread = exact ? Math.max(0, (totalCount.count ?? 0) - (readCount.count ?? 0)) : pageUnread;

  return NextResponse.json({
    ok: true,
    notifications: list.map((row) => ({ ...row, read: readIds.has((row as { id: string }).id) })),
    unread,
    unreadExact: exact,
  });
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "Supabase مش متظبط." }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let body: { ids?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }
  const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === "string" && id.length > 0) : [];
  if (!ids.length) return NextResponse.json({ ok: false, code: "missing_ids", message: "مفيش إشعارات محددة تتعلم مقروءة." }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const me = await sb.auth.getUser();
  if (me.error || !me.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "الجلسة مش صالحة." }, { status: 401 });
  const userId = me.data.user.id;

  // One row per (notification, person): marking the same one twice keeps the first time it was read.
  const marked = await sb
    .from("notification_reads")
    .upsert(ids.map((id) => ({ notification_id: id, user_id: userId })), { onConflict: "notification_id,user_id", ignoreDuplicates: true })
    .select("notification_id");
  if (marked.error) return NextResponse.json({ ok: false, code: "mark_failed", message: humanWriteError(marked.error, "الإشعار ماتعلّمش مقروء — جرّب تاني.") }, { status: 400 });

  // Read back: a policy that refuses comes back with no error and no row, and «اتعلّم مقروء» has to be the
  // database's answer.
  const check = await sb.from("notification_reads").select("notification_id").eq("user_id", userId).in("notification_id", ids);
  if (check.error) return NextResponse.json({ ok: false, code: "mark_unverified", message: humanWriteError(check.error, "مقدرناش نتأكد إن الإشعار اتعلّم مقروء.") }, { status: 400 });
  const saved = new Set(((check.data ?? []) as Array<{ notification_id: string }>).map((row) => row.notification_id));
  const missing = ids.filter((id) => !saved.has(id));
  if (missing.length) {
    return NextResponse.json(
      { ok: false, code: "not_marked", message: `${missing.length} من ${ids.length} إشعار ماتعلّموش مقروءين — إما مش موجودين أو مش من حقك تشوفهم.`, missing },
      { status: 409 },
    );
  }

  return NextResponse.json({ ok: true, marked: saved.size });
}
