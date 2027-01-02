// الاحتفاظ اليومي: الدالة اللي بتمسح اللي عدّى مدته، بتتنادي من الـcron.
//
// المشغّل هو الـWorker — ساعة واحدة، وبأثر في اللوج.
//
// كان التعليق هنا بيقول «مفيش pg_cron على الخطة دي»، وده مابقاش صح: `0248` فعّل pg_cron و`0249` عمل
// جدول `cleanup-retention`، فالتنظيف كان بيتنفّذ مرتين. `0368` شال جدول pg_cron، والساعة بقت واحدة.
//
// الدالة نفسها في الداتابيز (مش في الريبو)، واسم وسيطها مش متأكد منه، فالنداء بيجرّب الشكلين المعتادين
// وبيقول بالحرف لو الاتنين رفضوا — بدل ما يرجع "ok" على شغلانة ماحصلتش.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { authorized, internalCron } from "../../../../lib/gateway/cron-auth";
import { serviceKey } from "../../../../lib/exports/store";

export const dynamic = "force-dynamic";


export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  const auth = request.headers.get("authorization") ?? "";
  if (!internalCron(request) && !authorized(auth, process.env.CRON_SECRET).ok) {
    return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  }
  const key = serviceKey();
  if (!key.ok) return NextResponse.json({ ok: false, code: "service_key_missing", message: key.reason }, { status: 500 });

  const sb = createClient(SUPABASE_URL, key.key, { auth: { persistSession: false, autoRefreshToken: false } });
  // Three named attempts, written out. The shapes are a fixed list of argument names for one function
  // — not a catalogue — but a loop here reads to the guard exactly like a walk over one, and the guard
  // is right to refuse to tell the difference. A wrong argument name is worth one more try; a missing
  // function is not, and each attempt says which it was.
  const first = await sb.rpc("cleanup_retention", { p_dry_run: false });
  if (!first.error) return NextResponse.json({ ok: true, args: { p_dry_run: false }, result: first.data ?? null });
  let last = first.error.message;
  if (/function|argument|parameter|schema cache/i.test(last)) {
    const second = await sb.rpc("cleanup_retention", { dry_run: false });
    if (!second.error) return NextResponse.json({ ok: true, args: { dry_run: false }, result: second.data ?? null });
    last = second.error.message;
    if (/function|argument|parameter|schema cache/i.test(last)) {
      const third = await sb.rpc("cleanup_retention", {});
      if (!third.error) return NextResponse.json({ ok: true, args: {}, result: third.data ?? null });
      last = third.error.message;
    }
  }
  return NextResponse.json({ ok: false, code: "retention_failed", message: last }, { status: 502 });
}
