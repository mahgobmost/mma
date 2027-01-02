// Taking the alerts to the browser.
//
// A row in `notifications` is what the feed reads; a push is the same row arriving on the phone
// without the page being open. Sending is separate from writing on purpose: a push service that is
// slow or angry must never fail the thing that caused the alert.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "../config";
import { serviceKey } from "../exports/store";
import { sendPush, type PushSubscriptionRow } from "./webpush";
import { VAPID_PUBLIC_KEY, VAPID_SUBJECT, vapidPrivateJwk } from "./vapid";

/**
 * How many browsers one alert reaches. The cap is the free Worker's own subrequest budget: fifty pushes
 * are fifty calls to fifty push services, and a loop over a thousand of them is a request that dies
 * half-way. The cap is not the problem — the silence was: a workspace with fifty-one subscriptions had
 * one browser quietly left out, and nothing anywhere said so. `subscribers` and `remaining` say it.
 */
export const SUBSCRIPTION_LIMIT = 50;

export type DispatchResult = {
  sent: number;
  dropped: number;
  considered: number;
  /** Why nothing was delivered, as a code — never a database sentence, because this string is read by
   *  a shopper's browser on the order route. */
  skipped: string | null;
  /** How many browsers this workspace has subscribed, and how many the cap left out this time. */
  subscribers: number;
  remaining: number;
};

/** The answer for a dispatch that never got as far as a subscription. */
function idle(considered: number, skipped: string): DispatchResult {
  return { sent: 0, dropped: 0, considered, skipped, subscribers: 0, remaining: 0 };
}

type Note = {
  title: string;
  body: string | null;
  event: string;
  /** المستلم لو الإشعار موجّه لشخص. `null`/غايب = إشعار المتجر، وبيوصل لكل المشتركين. */
  userId?: string | null;
};

/** The service client. A push speaks for the workspace, so the public key is the wrong key here. */
function writer(): { ok: true; sb: SupabaseClient } | { ok: false; reason: string } {
  const key = serviceKey();
  if (!key.ok) return { ok: false, reason: key.reason };
  return { ok: true, sb: createClient(SUPABASE_URL, key.key, { auth: { persistSession: false, autoRefreshToken: false } }) };
}

/**
 * One alert to every browser subscribed to the workspace. Returns how many browsers took it and how
 * many subscriptions turned out to be dead. The alert is the caller's to write; this only delivers.
 */
export async function pushNote(workspaceId: string, note: Note): Promise<DispatchResult> {
  const privateJwk = vapidPrivateJwk();
  if (!privateJwk) return idle(1, "vapid_key_missing");
  const made = writer();
  if (!made.ok) return idle(1, made.reason);

  // `count` rides along with the capped read, so the cap can be reported instead of guessed at.
  let subsQuery = made.sb
    .from("push_subscriptions")
    .select("id,endpoint,p256dh,auth", { count: "exact" })
    .eq("workspace_id", workspaceId);
  // إشعار شخصي بيتبعت لصاحبه بس: من غير الشرط ده كان بيوصل لكل الأجهزة المشتركة على المساحة، وده تسريب
  // خبر موجّه لشخص على تليفون حد تاني.
  if (note.userId) subsQuery = subsQuery.eq("user_id", note.userId);
  const subs = await subsQuery.limit(SUBSCRIPTION_LIMIT);
  if (subs.error) {
    // The database's own sentence stays in the log. This result travels to the shopper's browser on the
    // order route, and a visitor is not the person who can fix a policy on push_subscriptions.
    console.error(`push/dispatch: subscription_read_failed: ${subs.error.message}`);
    return idle(1, "subscription_read_failed");
  }
  const subscriptions = (subs.data ?? []) as Array<PushSubscriptionRow & { id: string }>;
  const subscribers = subs.count ?? subscriptions.length;
  const remaining = Math.max(0, subscribers - subscriptions.length);
  if (!subscriptions.length) return idle(1, "no_subscription");

  let sent = 0;
  let dropped = 0;
  for (const subscription of subscriptions) {
    const result = await sendPush(
      subscription,
      { title: note.title, body: note.body ?? "", url: "/notifications", event: note.event },
      { publicKey: VAPID_PUBLIC_KEY, privateJwk, subject: VAPID_SUBJECT },
    );
    if (result.ok) sent += 1;
    if (result.gone) {
      // Read back: a refused delete answers with no error and no row, and a dead subscription would be
      // retried on every alert for ever — every send failing again, and «dropped» counting rows that are
      // still there.
      const removed = await made.sb.from("push_subscriptions").delete().eq("id", subscription.id).select("id");
      if (removed.error || !((removed.data ?? []) as unknown[]).length) {
        console.error("push/dispatch: dead subscription not removed", removed.error?.message ?? "no row returned", { subscription: subscription.id });
      } else {
        dropped += 1;
      }
    }
  }
  return { sent, dropped, considered: 1, skipped: sent ? null : "push_refused", subscribers, remaining };
}

/**
 * The workspace's waiting alerts, for the catch-up tick: anything that never reached a phone — a
 * push service that refused earlier, an alert written while the secret was missing — is tried again.
 */
export async function dispatchPending(workspaceId: string, limit = 5): Promise<DispatchResult> {
  if (!vapidPrivateJwk()) return idle(0, "vapid_key_missing");
  const made = writer();
  if (!made.ok) return idle(0, made.reason);

  const notes = await made.sb
    .from("notifications")
    .select("id,title,body,event,user_id")
    .eq("workspace_id", workspaceId)
    .eq("channel", "in_app")
    .is("sent_at", null)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (notes.error) {
    // Same rule as the subscriptions read: the reason is a code, and the database's own words are logged.
    console.error(`push/dispatch: notes_read_failed: ${notes.error.message}`);
    return idle(0, "notes_read_failed");
  }
  const rows = ((notes.data ?? []) as Array<{ id: string; title: string; body: string | null; event: string; user_id: string | null }>).map(
    (row) => ({ ...row, userId: row.user_id }),
  );
  // Nothing waiting is a real answer, and it says so: `nothing_pending`, not an empty success.
  if (!rows.length) return idle(0, "nothing_pending");

  let sent = 0;
  let dropped = 0;
  let subscribers = 0;
  let remaining = 0;
  for (const note of rows) {
    const result = await pushNote(workspaceId, note);
    sent += result.sent;
    dropped += result.dropped;
    // Every note in the batch is the same workspace, so the cap is the same cap: the widest reading is
    // the honest one to report.
    subscribers = Math.max(subscribers, result.subscribers);
    remaining = Math.max(remaining, result.remaining);
    if (result.sent > 0) {
      // Read back: zero rows means the note stays pending, and the next tick sends it again — the same
      // alert arriving twice on the phone is how a merchant stops trusting the channel.
      const marked = await made.sb.from("notifications").update({ sent_at: new Date().toISOString() }).eq("id", note.id).select("id");
      if (marked.error || !((marked.data ?? []) as unknown[]).length) {
        console.error("push/dispatch: note not marked sent", marked.error?.message ?? "no row returned", { note: note.id });
      }
    }
  }
  return { sent, dropped, considered: rows.length, skipped: sent ? null : "push_refused", subscribers, remaining };
}
