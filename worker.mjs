// The Worker's entry: OpenNext's fetch handler, plus the one thing a request can never do —
// run on a clock.
//
// The queue and the schedules were both written to be driven by a tick, and nothing drove them:
// a due schedule only became a job when a person pressed a button, and a queued job only ran when
// a screen asked it to. So an automation set for every morning waited for someone to open the app,
// and a failed run sat in the queue until it was looked at. Cloudflare's cron trigger is the missing
// driver; this file is the only place it can be attached, because the generated handler has no room
// for a second export.
import app from "./.open-next/worker.js";

/** Where the cron calls back into. A Worker fetching its own hostname is an ordinary subrequest. */
const ORIGIN = "https://mma.mahgobmost.workers.dev";

/** The weekly trigger, matching `triggers.crons` in wrangler.jsonc. */
const WEEKLY_CRON = "0 3 * * SUN";

/** The daily trigger: the retention sweep, which has no pg_cron behind it on this plan. */
const DAILY_CRON = "0 4 * * *";

/** Jobs one cron may take off the queue. One tick runs one job, and a job can call a model. */
const TICKS = 6;

async function post(path, key) {
  const response = await fetch(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: "{}",
  });
  const text = await response.text();
  try {
    return { status: response.status, body: JSON.parse(text) };
  } catch {
    return { status: response.status, body: text.slice(0, 200) };
  }
}

export default {
  fetch: app.fetch,

  async scheduled(event, env, ctx) {
    // The tick reads across every workspace, so it needs the key that is allowed to: the anon key
    // sees one workspace's rows and would quietly do nothing. Without it the cron says so in the
    // log rather than pretending it ran.
    // The cron proves itself with a shared secret, not by claiming to be Cloudflare: a header anyone
    // can set is not authentication. The route compares it in constant time and reads with the service
    // key, so nothing secret is ever sent from here except this one value.
    const key = (env.CRON_SECRET ?? "").trim();
    if (key.length < 16) {
      console.error("[cron] CRON_SECRET is not set (or shorter than 16 characters); nothing was ticked");
      return;
    }

    const run = (async () => {
      const started = new Date().toISOString();

      // The weekly jobs run on their own trigger, not every five minutes: re-checking every stored
      // copy is real work against the model-free guard, and doing it 288 times a day would spend the
      // Worker's budget on the same rows. `event.cron` is what the trigger fired, so the branch is on
      // the schedule itself and not on a guess about the clock.
      if (event.cron === DAILY_CRON) {
        const retention = await post("/api/jobs/retention", key);
        const body = retention.body && typeof retention.body === "object" ? retention.body : {};
        console.log(`[cron] ${started} daily retention status=${retention.status} ok=${body.ok ?? "?"} ${body.message ?? ""}`);
        return;
      }

      if (event.cron === WEEKLY_CRON) {
        const audit = await post("/api/copy/audit", key);
        const body = audit.body && typeof audit.body === "object" ? audit.body : {};
        console.log(`[cron] ${started} weekly copy audit status=${audit.status} ok=${body.ok ?? "?"} checked=${body.checked ?? "?"} message=${body.message ?? ""}`);
        return;
      }

      const schedules = await post("/api/schedules/tick", key);
      const fired = schedules.body && typeof schedules.body === "object" ? schedules.body.fired?.length ?? 0 : 0;

      let ran = 0;
      let last = null;
      for (let i = 0; i < TICKS; i += 1) {
        last = await post("/api/jobs/tick", key);
        const body = last.body;
        if (!body || typeof body !== "object" || !body.ran) break;
        ran += 1;
        // A job that failed stays queued for a retry; taking it again in the same cron would spend
        // the whole tick on one broken job and starve the rest.
        if (body.ok === false) break;
      }
      console.log(`[cron] ${started} cron=${event.cron} schedules_due=${fired} jobs_run=${ran} last_status=${last?.status ?? "none"}`);
    })();

    ctx.waitUntil(run);
  },
};
