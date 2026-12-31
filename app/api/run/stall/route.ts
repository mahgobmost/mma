// Closing the runs nobody is driving.
//
// A run that stopped mid-stage stays `running` for ever, and the desk then shows four runs of a project
// all claiming to work. The database has `stall_stale_runs(minutes)` for exactly this, but it is granted
// to the service role only — so the browser cannot call it and the Worker has no cron of its own. This
// route is the Worker's hand: it runs with the service key, and it is called once every quarter of an
// hour from the runs screen.
import { NextResponse } from "next/server";
import { publicReader, hasServiceKey } from "../../../../lib/landing/public-reader";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // A mutation endpoint anyone can call is a mutation endpoint anyone can call a thousand times. It runs
  // from the runs screen, which is signed in, so the session is required — the service key stays the
  // Worker's own, not the caller's.
  const auth = (request.headers.get("authorization") ?? "").replace(/^bearer\s+/i, "").trim();
  if (!auth) {
    return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });
  }
  if (!hasServiceKey()) {
    return NextResponse.json({ ok: false, code: "no_service_key", message: "مفتاح الخدمة مش متظبط — التنضيف مابيتنفذش." }, { status: 501 });
  }
  const call = await publicReader().rpc("stall_stale_runs", { p_minutes: 30 });
  // A run that stalled and stayed stalled is not «running»: it is finished, badly, and the reason is on
  // the row. Without this the desk shows work in progress that nobody is doing.
  const closed = await publicReader().rpc("fail_abandoned_runs", { p_minutes: 30 });
  if (call.error) return NextResponse.json({ ok: false, message: call.error.message }, { status: 500 });
  return NextResponse.json({ ok: true, stalled: call.data ?? null, failed: closed.error ? null : closed.data ?? 0 });
}
