// حالة حدود المنصة — الرقم اللي بيقرره الـWorker قبل ما يقفل الكتابة.
//
// داخلي بحت: الـWorker بيسأله كل ٥ دقايق من جوّه نفسه (`x-mma-internal`)، و`worker.mjs` بيشيل الهيدر ده
// من كل طلب جاي من الشبكة، فمفيش حد من برّه بيقدر يوصله. الرد للعالم كله ٤٠٣، ومفيش فيه أي تفصيل.
//
// **ليه الرقم من تحليلات Cloudflare:** عدّاد جوّه الـWorker بيعدّ اللي بيعدّي عليه بس، والملفات الساكنة
// ممكن تتقدّم من غيره — فعدّادنا بيعدّ أقل من الحقيقة. الرقم اللي بيسقّط الخطة هو بتاع المنصة، فبنقرا ده.
//
// ولو الإعداد ناقص (`CF_ACCOUNT_ID` / `CF_API_TOKEN`): الرد بيقول `measured:false` و`why` بالاسم، والـWorker
// بيسجّل السطر ده ومابيرفضش حاجة. «غير مقيس» مابيتحوّلش لصفر ولا لرفض.
import { NextResponse } from "next/server";
import { internalCron } from "@/lib/gateway/cron-auth";
import { readUsage } from "@/lib/ops/cf-usage";
import {
  LIMITS_SOURCE,
  PLATFORM_LIMITS,
  WARN_PCT,
  CAP_PCT,
  classify,
  limitsFromEnv,
  pctOf,
  refusalBody,
} from "@/lib/ops/platform-limits";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!internalCron(request)) {
    return NextResponse.json({ ok: false, code: "internal_only" }, { status: 403 });
  }

  const env = process.env as Record<string, string | undefined>;
  const config = limitsFromEnv(env);
  const now = new Date();

  if (!config.measured) {
    return NextResponse.json({
      ok: true,
      measured: false,
      why: "cf_credentials_missing",
      missing: config.missing,
      used: null,
      limit: config.requestsPerDay,
      pct: null,
      state: "unmeasured",
      thresholds: { warn: WARN_PCT, cap: CAP_PCT },
      limits: PLATFORM_LIMITS,
      source: LIMITS_SOURCE,
      checked_at: now.toISOString(),
    });
  }

  const usage = await readUsage(
    { accountId: config.accountId, token: config.token, scriptName: config.scriptName },
    now,
    async (url, init) => {
      const response = await fetch(url, init);
      // رد غير ٢٠٠ مش رقم: بيترجع null، والراوت بيقول «غير مقيس» بدل ما يقرا جسم خطأ كأنه بيانات.
      if (!response.ok) return null;
      return response.json();
    },
  );

  if (!usage) {
    return NextResponse.json({
      ok: true,
      measured: false,
      why: "cf_analytics_unreadable",
      used: null,
      limit: config.requestsPerDay,
      pct: null,
      state: "unmeasured",
      thresholds: { warn: WARN_PCT, cap: CAP_PCT },
      source: LIMITS_SOURCE,
      checked_at: now.toISOString(),
    });
  }

  const pct = pctOf(usage.requests, config.requestsPerDay);
  const state = classify(pct);
  return NextResponse.json({
    ok: true,
    measured: true,
    used: usage.requests,
    limit: config.requestsPerDay,
    pct,
    state,
    // الرفض بيتبعت جاهز للـWorker: نص واحد، مصدر واحد، ومفيش نسختين من الرسالة تختلفوا مع الوقت.
    refusal: state === "cap" ? refusalBody(usage.requests, config.requestsPerDay) : null,
    errors: usage.errors,
    subrequests: usage.subrequests,
    cpu_p99: usage.cpuP99,
    buckets: usage.buckets,
    thresholds: { warn: WARN_PCT, cap: CAP_PCT },
    limits: PLATFORM_LIMITS,
    source: LIMITS_SOURCE,
    checked_at: now.toISOString(),
  });
}
