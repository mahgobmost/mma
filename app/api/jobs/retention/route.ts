// الاحتفاظ اليومي: الدالة اللي بتمسح اللي عدّى مدته، بتتنادي من الـcron.
//
// مفيش pg_cron على الخطة دي، فالمشغّل هو الـWorker. الدالة نفسها في الداتابيز (مش في الريبو)،
// واسم وسيطها مش متأكد منه، فالنداء بيجرّب الشكلين المعتادين وبيقول بالحرف لو الاتنين رفضوا —
// بدل ما يرجع "ok" على شغلانة ماحصلتش.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { authorized } from "../../../../lib/gateway/cron-auth";
import { serviceKey } from "../../../../lib/exports/store";

export const dynamic = "force-dynamic";

const ARG_SHAPES = [{ p_dry_run: false }, { dry_run: false }, {}];

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  const auth = request.headers.get("authorization") ?? "";
  if (!authorized(auth, process.env.CRON_SECRET).ok) {
    return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });
  }
  const key = serviceKey();
  if (!key.ok) return NextResponse.json({ ok: false, code: "service_key_missing", message: key.reason }, { status: 500 });

  const sb = createClient(SUPABASE_URL, key.key, { auth: { persistSession: false, autoRefreshToken: false } });
  let last = "";
  for (const args of ARG_SHAPES) {
    const call = await sb.rpc("cleanup_retention", args);
    if (!call.error) return NextResponse.json({ ok: true, args, result: call.data ?? null });
    last = call.error.message;
    // A wrong argument name is worth one more try; a missing function is not.
    if (!/function|argument|parameter|schema cache/i.test(last)) break;
  }
  return NextResponse.json({ ok: false, code: "retention_failed", message: last }, { status: 502 });
}
