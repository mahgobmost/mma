// The Worker's entry: OpenNext's fetch handler, plus the one thing a request can never do —
// run on a clock.
//
// The queue and the schedules were both written to be driven by a tick, and nothing drove them:
// a due schedule only became a job when a person pressed a button, and a queued job only ran when
// a screen asked it to. So an automation set for every morning waited for someone to open the app,
// and a failed run sat in the queue until it was looked at. Cloudflare's cron trigger is the missing
// driver; this file is the only place it can be attached, because the generated handler has no room
// for a second export.
//
// The cron used to call back over HTTP with a shared secret. That made a clock need a network hop and a
// secret to do work it was already inside the Worker to do — and when the secret was not set, the whole
// queue stopped in silence while the screens said «بيتجهّز». The cron now calls the app's own handler
// in the same isolate: no hostname, no subrequest, no secret. The routes still accept the secret when it
// is set, for a person testing a tick by hand.
import app from "./.open-next/worker.js";

/** The weekly trigger, matching `triggers.crons` in wrangler.jsonc. */
const WEEKLY_CRON = "0 3 * * SUN";

/** The daily trigger: the retention sweep, which has no pg_cron behind it on this plan. */
const DAILY_CRON = "0 4 * * *";

/** Jobs one cron may take off the queue. One tick runs one job, and a job can call a model. */
const TICKS = 6;

/**
 * The marker that says «this request is the Worker's own».
 *
 * It is not authentication: every request that arrives from the network has this header removed before
 * the app sees it, so the only request carrying it is the one this file made.
 */
const INTERNAL = "x-mma-internal";

/** A name that resolves to nothing: the call never leaves the isolate, so there is no host to reach. */
const INTERNAL_ORIGIN = "https://internal.invalid";

async function callInternal(path, env, ctx) {
  const request = new Request(`${INTERNAL_ORIGIN}${path}`, {
    method: "POST",
    headers: { [INTERNAL]: "1", "content-type": "application/json" },
    body: "{}",
  });
  const response = await app.fetch(request, env, ctx);
  const text = await response.text();
  try {
    return { status: response.status, body: JSON.parse(text) };
  } catch {
    return { status: response.status, body: text.slice(0, 200) };
  }
}

export default {
  async fetch(request, env, ctx) {
    // A request from the network never carries the internal marker in: if it is there, it was sent by
    // someone hoping to look like the cron, and it is dropped before the app can read it.
    // نفس القاعدة لهيدرين المفتاح: الميدل وير بيكتبهم بعد ما يتحقق من المفتاح، فأي نسخة جاية من
    // الشبكة بتتشال قبل التطبيق — وإلا حد يكتب هاش مفتاح في الطلب ويعدّي على طول.
    const typedKeyHeader = request.headers.has("x-mma-key-hash") || request.headers.has("x-mma-key-org");
    if (request.headers.has(INTERNAL) || typedKeyHeader) {
      const headers = new Headers(request.headers);
      headers.delete(INTERNAL);
      headers.delete("x-mma-key-hash");
      headers.delete("x-mma-key-org");
      return app.fetch(new Request(request, { headers }), env, ctx);
    }
    return app.fetch(request, env, ctx);
  },

  async scheduled(event, env, ctx) {
    const run = (async () => {
      const started = new Date().toISOString();

      // The weekly and daily jobs run on their own trigger, not every five minutes: re-checking every
      // stored copy is real work against the model-free guard, and doing it 288 times a day would spend
      // the Worker's budget on the same rows. `event.cron` is what the trigger fired, so the branch is
      // on the schedule itself and not on a guess about the clock.
      if (event.cron === DAILY_CRON) {
        const retention = await callInternal("/api/jobs/retention", env, ctx);
        const body = retention.body && typeof retention.body === "object" ? retention.body : {};
        console.log(`[cron] ${started} daily retention status=${retention.status} ok=${body.ok ?? "?"} ${body.message ?? ""}`);
        return;
      }

      if (event.cron === WEEKLY_CRON) {
        const audit = await callInternal("/api/copy/audit", env, ctx);
        const body = audit.body && typeof audit.body === "object" ? audit.body : {};
        console.log(`[cron] ${started} weekly copy audit status=${audit.status} ok=${body.ok ?? "?"} checked=${body.checked ?? "?"} message=${body.message ?? ""}`);
        return;
      }

      // كل مرحلة في try/catch لوحدها: مرحلة بترمي استثناء كانت بتقتل الكرون كله قبل ما يسجّل أي
      // حاجة، فالمهام تقعد `queued` والدنيا تبدو ساكتة. الفشل بيتكتب في اللوج، والدورة اللي بعده
      // بتكمّل شغلها.
      let fired = 0;
      let ran = 0;
      let last = null;
      try {
        const schedules = await callInternal("/api/schedules/tick", env, ctx);
        fired = schedules.body && typeof schedules.body === "object" ? schedules.body.fired?.length ?? 0 : 0;
      } catch (err) {
        console.log(`[cron] ${started} schedules_failed ${err instanceof Error ? err.message : String(err)}`);
      }
      for (let i = 0; i < TICKS; i += 1) {
        try {
          last = await callInternal("/api/jobs/tick", env, ctx);
        } catch (err) {
          // طلب مات في النص مش نهاية الدورة: اللي بعده بيكمّل، والصف اللي مات بيفضل `running` بنبضته.
          console.log(`[cron] ${started} tick_failed ${err instanceof Error ? err.message : String(err)}`);
          continue;
        }
        const body = last.body;
        if (!body || typeof body !== "object" || !body.ran) break;
        ran += 1;
        // A job that failed stays queued for a retry; taking it again in the same cron would spend
        // the whole tick on one broken job and starve the rest.
        if (body.ok === false) break;
      }
      // تسليم الـwebhooks المستحقة — في try/catch لوحده: endpoint وقع مايوقفش الطابور ولا الجدولة.
      try {
        const hooks = await callInternal("/api/webhooks/dispatch", env, ctx);
        const body = hooks.body && typeof hooks.body === "object" ? hooks.body : {};
        if (body.claimed) {
          console.log(`[cron] ${started} webhooks claimed=${body.claimed} delivered=${body.delivered} retrying=${body.retrying} failed=${body.failed}`);
        }
      } catch (err) {
        console.log(`[cron] ${started} webhooks_failed ${err instanceof Error ? err.message : String(err)}`);
      }
      // عدّاد حدود المنصة (بديل BLOCKED-$$ لخطة Workers Paid): قراءة واحدة كل دورة، من تحليلات
      // Cloudflare مش من عدّاد جوّه الـisolate — العدّاد الداخلي بيعدّ اللي بيعدّي عليه بس.
      // «غير مقيس» (measured:false) مابيمنعش حاجة ومابيتحسبش صفر: بيتكتب في اللوج بالسبب.
      try {
        const limits = await callInternal("/api/ops/limits", env, ctx);
        const body = limits.body && typeof limits.body === "object" ? limits.body : {};
        if (body.measured === false) {
          console.log(`[cron] ${started} limits_unmeasured why=${body.why ?? "?"}`);
        } else if (body.state === "cap") {
          console.error(`[cron] ${started} LIMITS_AT_CAP used=${body.used}/${body.limit} pct=${body.pct} — ${body.refusal?.message ?? "السقف اليومي اتقرّب"}`);
        } else {
          console.log(`[cron] ${started} limits used=${body.used}/${body.limit} pct=${body.pct} state=${body.state}`);
        }
      } catch (err) {
        console.log(`[cron] ${started} limits_failed ${err instanceof Error ? err.message : String(err)}`);
      }
      console.log(`[cron] ${started} cron=${event.cron} schedules_due=${fired} jobs_run=${ran} last_status=${last?.status ?? "none"} last=${last?.body && typeof last.body === "object" ? JSON.stringify(last.body).slice(0, 300) : String(last?.body ?? "").slice(0, 120)}`);
    })();

    ctx.waitUntil(run);
  },
};
