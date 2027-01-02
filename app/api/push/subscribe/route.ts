// A browser asking to be told. The row is the browser's own subscription: its endpoint, its two
// keys, and who it belongs to. Nothing else about the person is stored here.
import { NextResponse } from "next/server";
import { safePushEndpoint } from "@/lib/push/endpoint";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { VAPID_PUBLIC_KEY } from "../../../../lib/push/vapid";
import { SUBSCRIPTION_LIMIT } from "../../../../lib/push/dispatch";
import { humanWriteError } from "../../../../lib/ui/error-text";
import { callerOf, canEditWorkspace, forbiddenEdit, forbiddenWorkspace, ownsWorkspace } from "../../../../lib/api/workspace-guard";

export const dynamic = "force-dynamic";

function userClient(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function bearer(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

/** The public key the browser subscribes with, so the client never hard-codes it. */
export async function GET() {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  return NextResponse.json({ ok: true, publicKey: VAPID_PUBLIC_KEY });
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as {
    workspaceId?: string;
    endpoint?: string;
    keys?: { p256dh?: string; auth?: string };
  };
  const workspaceId = String(body.workspaceId ?? "").trim();
  // الـendpoint بيتفحص قبل التخزين: نطاقات Web Push معروفة، وأي حاجة تانية (عنوان داخلي، IP حرفي،
  // مستخدم وكلمة سر في العنوان) مش اشتراك متصفح — و`sendPush` بيعمل `fetch` عليه بتوكن VAPID.
  const endpoint = safePushEndpoint(body.endpoint);
  const p256dh = String(body.keys?.p256dh ?? "").trim();
  const auth = String(body.keys?.auth ?? "").trim();
  if (!workspaceId || !endpoint || !p256dh || !auth) {
    return NextResponse.json({ ok: false, code: "missing_fields", message: "الاشتراك ناقص: لازم المساحة والـendpoint والمفتاحين." }, { status: 400 });
  }

  const sb = userClient(token);
  // العضوية بتتفحص في الكود قبل الكتابة. `workspaceId` جاي من جسم الريكوست، والـRLS لوحدها كانت الحماية
  // الوحيدة: أي تغيير في الـpolicy كان بيخلّي أي حساب يسجّل متصفحه في مساحة متجر تاني. الشيك هنا مش
  // بديل للـpolicy — هو الطبقة اللي مابتتغيرش لو الـpolicy اتغيّرت.
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  // العضوية بتقرا، والتعديل بيسجّل. الشريك (viewer) مابيسجّلش متصفح على متجر — الاشتراك ده بيوجّه
  // تنبيهات المتجر لجهازه.
  if (!canEditWorkspace(guard.caller, workspaceId)) {
    return ownsWorkspace(guard.caller, workspaceId) ? forbiddenEdit() : forbiddenWorkspace();
  }
  const userId = guard.caller.userId;

  // One row per endpoint: a browser that subscribes twice (or changes keys) keeps one row.
  const written = await sb
    .from("push_subscriptions")
    .upsert({ workspace_id: workspaceId, user_id: userId, endpoint, p256dh, auth }, { onConflict: "endpoint" })
    .select("id");
  if (written.error) return NextResponse.json({ ok: false, code: "store_failed", message: humanWriteError(written.error, "الاشتراك ماتسجلش — جرّب تاني.") }, { status: 400 });
  // The browser has already asked the push service to send here. If no row was stored, the phone looks
  // subscribed and never buzzes, so the answer says the subscription did not land.
  if (!(written.data ?? []).length) {
    return NextResponse.json({ ok: false, code: "store_refused", message: "الاشتراك ماتسجلش — الصلاحية منعت الكتابة، فالتنبيهات مش هتوصل." }, { status: 403 });
  }

  // One alert reaches fifty browsers. A merchant adding the fifty-first is told here, at the moment she
  // adds it, instead of finding out later that one phone never buzzed.
  const counted = await sb.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId);
  const subscribers = counted.count ?? 0;
  if (subscribers > SUBSCRIPTION_LIMIT) {
    return NextResponse.json({
      ok: true,
      warning: `المتصفحات المشتركة ${subscribers}، والتنبيه بيوصل لأول ${SUBSCRIPTION_LIMIT} بس — ${subscribers - SUBSCRIPTION_LIMIT} مش هيوصلهم.`,
    });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { endpoint?: string };
  const endpoint = String(body.endpoint ?? "").trim();
  if (!endpoint) return NextResponse.json({ ok: false, code: "missing_endpoint" }, { status: 400 });
  // الحذف محصور على صاحب الاشتراك: `endpoint` لوحده كان بيسمح لأي حساب يشيل اشتراك حد تاني لو عرف
  // الرابط.
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const removed = await userClient(token).from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", guard.caller.userId).select("id");
  if (removed.error) return NextResponse.json({ ok: false, code: "delete_failed", message: humanWriteError(removed.error, "الاشتراك ماتشالش — جرّب تاني.") }, { status: 400 });
  // The browser is about to unsubscribe itself; if the row stayed, the next push goes to an endpoint
  // that no longer answers, and the merchant keeps a subscription she turned off.
  if (!(removed.data ?? []).length) return NextResponse.json({ ok: false, code: "delete_refused", message: "الاشتراك ماتشالش من السجل — جرّب تاني." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
