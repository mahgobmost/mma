// فحص التنبيهات — بيتنادى من كرون الـWorker، مش من حد برّه.
//
// الأرقام اللي بيقيسها هنا هي اللي بقت موجودة فعلًا في القاعدة النهارده: مهام فشلت، رنز واقفة، وأوردرات.
// والباقي (أخطاء، فحص سكيما، حد المنصة، عمر النسخة) بيتكتب `null` **بسبب مكتوب** في `unmeasured` — لأن
// الرقم اللي مش مقيس مايتحسبش «تمام»، واختراعه أسوأ من غيابه.
//
// **ليه بحساب الخدمة:** الراوت ده مالوش مستخدم. قراءة `jobs`/`runs`/`landing_orders` بتوكن anon تحت RLS
// بترجّع صفر صف — يعني «كل حاجة تمام» وهي مش كده. `runWriter` هو نفس مسار الكتابة اللي الكرون بيستخدمه،
// ولو المفتاح مش متظبط بيرمي رسالة بالاسم، والراوت بيقولها بدل ما يبلعها.
//
// و`paused_approval` **مش** رن واقف: ده رن مستني موافقة إنسان، وعدّه في «واقف» بيولّد تنبيه كل ٥ دقايق
// على حاجة شغالة زي ما هي.
import { NextResponse } from "next/server";
import { internalCron } from "@/lib/gateway/cron-auth";
import { runWriter } from "@/lib/runs/bookkeeping";
import { evaluate, summarize, unmeasured, type Metrics } from "@/lib/ops/alert-rules";

export const dynamic = "force-dynamic";

const HOUR_MS = 60 * 60 * 1000;
/** الرن اللي عدّى عليه ربع ساعة بلا تحديث وهو `running` = واقف. */
const STUCK_AFTER_MS = 15 * 60 * 1000;

type CountResult = number | null;

async function countRows(
  query: PromiseLike<{ count: number | null; error: { message?: string } | null }>,
): Promise<CountResult> {
  try {
    const { count, error } = await query;
    if (error) return null;
    return typeof count === "number" ? count : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  if (!internalCron(request)) {
    return NextResponse.json({ ok: false, code: "internal_only" }, { status: 403 });
  }

  let db;
  try {
    db = runWriter();
  } catch (caught) {
    return NextResponse.json(
      {
        ok: false,
        code: "service_key_missing",
        message: caught instanceof Error ? caught.message : "مفتاح الخدمة مش متظبط، فالأرقام مش هتتقاس.",
      },
      { status: 500 },
    );
  }

  const now = new Date();
  const iso = (ms: number) => new Date(ms).toISOString();
  const hourAgo = iso(now.getTime() - HOUR_MS);
  const twoHoursAgo = iso(now.getTime() - 2 * HOUR_MS);
  const staleBefore = iso(now.getTime() - STUCK_AFTER_MS);

  const failedJobsLastHour = await countRows(
    db.from("jobs").select("id", { count: "exact", head: true }).eq("status", "failed").gte("updated_at", hourAgo),
  );
  const stuckRuns = await countRows(
    db
      .from("runs")
      .select("id", { count: "exact", head: true })
      .eq("status", "running")
      .lt("updated_at", staleBefore)
      .is("deleted_at", null),
  );
  const ordersLastHour = await countRows(
    db.from("landing_orders").select("id", { count: "exact", head: true }).gte("created_at", hourAgo),
  );
  const ordersPrevHour = await countRows(
    db
      .from("landing_orders")
      .select("id", { count: "exact", head: true })
      .gte("created_at", twoHoursAgo)
      .lt("created_at", hourAgo),
  );

  const metrics: Metrics = {
    ordersLastHour,
    ordersPrevHour,
    failedJobsLastHour,
    stuckRuns,
    // دول لسه بلا مصدر مقيس في الراوت ده — مكتوبين بالاسم في الرد، ومش بيتحوّلوا لصفر.
    errorEventsLastHour: null,
    schemaChecked: null,
    platformPct: null,
    lastBackupAgeHours: null,
  };

  const alerts = evaluate(metrics);
  const raised: Array<{ key: string; ok: boolean; id: string | null; error: string | null }> = [];

  for (const alert of alerts) {
    const { data, error } = await db.rpc("ops_alert_raise", {
      p_key: alert.key,
      p_severity: alert.severity,
      p_title: alert.title,
      p_action: alert.action,
      // الأرقام اللي ولّدت التنبيه بتتخزن معاه: بعد أسبوع، التنبيه لسه مفهوم من غير ما نستنتج حالته.
      p_metrics: { ...metrics, at: now.toISOString() },
    });
    raised.push({
      key: alert.key,
      ok: !error,
      id: error ? null : ((data as { id?: string } | null)?.id ?? null),
      error: error?.message ?? null,
    });
  }

  const summary = summarize(alerts, metrics);
  console.log(`[alerts] ${now.toISOString()} ${summary} raised=${raised.filter((row) => row.ok).length}/${raised.length}`);

  return NextResponse.json({
    ok: true,
    summary,
    alerts,
    raised,
    unmeasured: unmeasured(metrics),
    checked_at: now.toISOString(),
  });
}
