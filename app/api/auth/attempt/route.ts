// محاولة دخول أو تسجيل واحدة: تُعدّ، وبعدها الشاشة بتنادي Supabase.
//
// **الحد ده مش سياج كامل، ومكتوب صريح:** Supabase Auth بيتنادى من المتصفح بمفتاح `anon` العام، فأي حد
// بيبعت على GoTrue مباشرة مابيعدّيش من هنا. اللي بيغطيه: كل مستخدم حقيقي للشاشة، وأي سكربت بيستخدم
// الواجهة. السياج الكامل = Turnstile أو قاعدة حد على الحافة، والاتنين عند صاحب النظام.
//
// العدّاد في القاعدة (0367) مش في ذاكرة الـisolate، وإلا كل نسخة من الـWorker كانت بتعدّ لوحدها.
import { NextResponse } from "next/server";
import { AUTH_RULE, refusalBody, sharedHeaders, takeAuthAttempt } from "@/lib/gateway/shared-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const caller = `ip:${ip}`;

  const decision = await takeAuthAttempt(caller, async (bucket, rule) => {
    const { createClient } = await import("@supabase/supabase-js");
    const { SUPABASE_ANON_KEY, SUPABASE_URL } = await import("@/lib/config");
    const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await sb.rpc("rate_limit_take", {
      p_bucket: bucket,
      p_limit: rule.limit,
      p_window_seconds: rule.windowSeconds,
    });
    if (error) throw new Error(error.message);
    return data;
  });

  const headers = { "Content-Type": "application/json", ...sharedHeaders(decision, AUTH_RULE) };
  if (!decision.allowed) return new NextResponse(refusalBody("auth.attempt", decision), { status: 429, headers });
  return new NextResponse(JSON.stringify({ ok: true, degraded: decision.degraded }), { status: 200, headers });
}
