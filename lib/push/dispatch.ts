// Taking the pending alerts to the browser.
//
// A row in `notifications` is what the feed reads; a push is the same row arriving on the phone
// without the page being open. Sending is separate from writing on purpose: a push service that is
// slow or angry must never fail the thing that caused the alert.
import { publicReader } from "../landing/public-reader";
import { sendPush, type PushSubscriptionRow } from "./webpush";
import { VAPID_PUBLIC_KEY, VAPID_SUBJECT, vapidPrivateJwk } from "./vapid";

export type DispatchResult = { sent: number; dropped: number; considered: number; skipped: string | null };

/**
 * Send the workspace's pending alerts to every browser subscribed to it, then stamp `sent_at` on
 * the rows that reached at least one. A subscription the push service reports as gone is deleted.
 */
export async function dispatchPending(workspaceId: string, limit = 5): Promise<DispatchResult> {
  const privateJwk = vapidPrivateJwk();
  if (!privateJwk) return { sent: 0, dropped: 0, considered: 0, skipped: "vapid_key_missing" };
  if (!workspaceId) return { sent: 0, dropped: 0, considered: 0, skipped: "no_workspace" };

  const sb = publicReader();
  const notes = await sb
    .from("notifications")
    .select("id,title,body,event")
    .eq("workspace_id", workspaceId)
    .eq("channel", "in_app")
    .is("sent_at", null)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (notes.error) return { sent: 0, dropped: 0, considered: 0, skipped: notes.error.message };
  const rows = (notes.data ?? []) as Array<{ id: string; title: string; body: string | null; event: string }>;
  if (!rows.length) return { sent: 0, dropped: 0, considered: 0, skipped: null };

  const subs = await sb.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("workspace_id", workspaceId).limit(50);
  if (subs.error) return { sent: 0, dropped: 0, considered: rows.length, skipped: subs.error.message };
  const subscriptions = (subs.data ?? []) as Array<PushSubscriptionRow & { id: string }>;
  if (!subscriptions.length) return { sent: 0, dropped: 0, considered: rows.length, skipped: "no_subscription" };

  let sent = 0;
  let dropped = 0;
  for (const note of rows) {
    let delivered = false;
    for (const subscription of subscriptions) {
      const result = await sendPush(
        subscription,
        { title: note.title, body: note.body ?? "", url: "/notifications", event: note.event },
        { publicKey: VAPID_PUBLIC_KEY, privateJwk, subject: VAPID_SUBJECT },
      );
      if (result.ok) delivered = true;
      if (result.gone) {
        await sb.from("push_subscriptions").delete().eq("id", subscription.id);
        dropped += 1;
      }
    }
    if (delivered) {
      await sb.from("notifications").update({ sent_at: new Date().toISOString() }).eq("id", note.id);
      sent += 1;
    }
  }
  return { sent, dropped, considered: rows.length, skipped: null };
}
