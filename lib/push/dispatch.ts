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

export type DispatchResult = { sent: number; dropped: number; considered: number; skipped: string | null };

type Note = { title: string; body: string | null; event: string };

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
  if (!privateJwk) return { sent: 0, dropped: 0, considered: 1, skipped: "vapid_key_missing" };
  const made = writer();
  if (!made.ok) return { sent: 0, dropped: 0, considered: 1, skipped: made.reason };

  const subs = await made.sb.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("workspace_id", workspaceId).limit(50);
  if (subs.error) {
    // The database's own sentence stays in the log. This result travels to the shopper's browser on the
    // order route, and a visitor is not the person who can fix a policy on push_subscriptions.
    console.error(`push/dispatch: subscription_read_failed: ${subs.error.message}`);
    return { sent: 0, dropped: 0, considered: 1, skipped: "subscription_read_failed" };
  }
  const subscriptions = (subs.data ?? []) as Array<PushSubscriptionRow & { id: string }>;
  if (!subscriptions.length) return { sent: 0, dropped: 0, considered: 1, skipped: "no_subscription" };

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
      await made.sb.from("push_subscriptions").delete().eq("id", subscription.id);
      dropped += 1;
    }
  }
  return { sent, dropped, considered: 1, skipped: sent ? null : "push_refused" };
}

/**
 * The workspace's waiting alerts, for the catch-up tick: anything that never reached a phone — a
 * push service that refused earlier, an alert written while the secret was missing — is tried again.
 */
export async function dispatchPending(workspaceId: string, limit = 5): Promise<DispatchResult> {
  if (!vapidPrivateJwk()) return { sent: 0, dropped: 0, considered: 0, skipped: "vapid_key_missing" };
  const made = writer();
  if (!made.ok) return { sent: 0, dropped: 0, considered: 0, skipped: made.reason };

  const notes = await made.sb
    .from("notifications")
    .select("id,title,body,event")
    .eq("workspace_id", workspaceId)
    .eq("channel", "in_app")
    .is("sent_at", null)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (notes.error) {
    // Same rule as the subscriptions read: the reason is a code, and the database's own words are logged.
    console.error(`push/dispatch: notes_read_failed: ${notes.error.message}`);
    return { sent: 0, dropped: 0, considered: 0, skipped: "notes_read_failed" };
  }
  const rows = (notes.data ?? []) as Array<{ id: string } & Note>;
  // Nothing waiting is a real answer, and it says so: `nothing_pending`, not an empty success.
  if (!rows.length) return { sent: 0, dropped: 0, considered: 0, skipped: "nothing_pending" };

  let sent = 0;
  let dropped = 0;
  for (const note of rows) {
    const result = await pushNote(workspaceId, note);
    sent += result.sent;
    dropped += result.dropped;
    if (result.sent > 0) await made.sb.from("notifications").update({ sent_at: new Date().toISOString() }).eq("id", note.id);
  }
  return { sent, dropped, considered: rows.length, skipped: sent ? null : "push_refused" };
}
