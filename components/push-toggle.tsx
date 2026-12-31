"use client";
// «شغّل الإشعارات»: the one press that lets an alert reach the phone with the page closed.
//
// The browser holds the subscription; this only asks for it and tells the server where to send.
// Nothing here decides what is worth telling — that is the alert itself.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { humanWriteError } from "@/lib/ui/error-text";

type State = "unknown" | "unsupported" | "off" | "on" | "denied";

/** The key as an ArrayBuffer, which is what `applicationServerKey` accepts. */
const keyBuffer = (text: string): ArrayBuffer => {
  const bytes = fromB64u(text);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
};

const fromB64u = (text: string): Uint8Array => {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
};

export function PushToggle() {
  const [state, setState] = useState<State>("unknown");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const registration = useCallback(async (): Promise<ServiceWorkerRegistration | null> => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
    try {
      return await navigator.serviceWorker.register("/sw.js");
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const reg = await registration();
      if (!alive) return;
      if (!reg) { setState("unsupported"); return; }
      const existing = await reg.pushManager.getSubscription();
      if (!alive) return;
      if (existing) setState("on");
      else if (typeof Notification !== "undefined" && Notification.permission === "denied") setState("denied");
      else setState("off");
    })();
    return () => { alive = false; };
  }, [registration]);

  async function enable() {
    setBusy(true); setNote(null);
    try {
      const reg = await registration();
      if (!reg) { setState("unsupported"); setNote("المتصفح ده مش بيدعم الإشعارات."); return; }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setState(permission === "denied" ? "denied" : "off"); setNote("من غير إذن المتصفح مفيش إشعار هيوصل."); return; }
      const { data: session } = await supabase().auth.getSession();
      const token = session.session?.access_token;
      if (!token) { setNote("لازم تسجل دخول الأول."); return; }
      const keyResponse = await fetch("/api/push/subscribe", { headers: { authorization: `Bearer ${token}` } });
      const keyBody = (await keyResponse.json()) as { publicKey?: string };
      if (!keyBody.publicKey) { setNote("مفتاح الإشعارات مش متضبط على السيرفر."); return; }
      const subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBuffer(keyBody.publicKey) });
      const { id: workspaceId } = await activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0]);
      if (!workspaceId) { setNote("مفيش مساحة عمل مرتبطة بحسابك."); return; }
      const saved = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ workspaceId, endpoint: subscription.endpoint, keys: subscription.toJSON().keys }),
      });
      const savedBody = (await saved.json()) as { ok?: boolean; message?: string; warning?: string };
      if (!saved.ok) { setNote(savedBody.message ?? "الاشتراك ماتسجلش."); return; }
      setState("on");
      // A workspace past the push cap still subscribes; it just does not reach every browser, and the
      // server says which number it stopped at. Saying «شغالة» alone would be the silence the cap was.
      setNote(savedBody.warning ?? "الإشعارات شغالة على المتصفح ده.");
    } catch (thrown) {
      // إذن المتصفح ممكن يرفض، والشبكة ممكن تقطع قبل ما الاشتراك يتسجل — الاتنين كانوا بيسكتوا.
      setNote(`الإشعارات ماتشغلتش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true); setNote(null);
    try {
      const reg = await registration();
      const subscription = reg ? await reg.pushManager.getSubscription() : null;
      if (!subscription) { setState("off"); return; }
      const { data: session } = await supabase().auth.getSession();
      const token = session.session?.access_token;
      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "content-type": "application/json", authorization: `Bearer ${token ?? ""}` },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      });
      await subscription.unsubscribe();
      setState("off");
      setNote("الإشعارات اتقفلت على المتصفح ده.");
    } catch (thrown) {
      setNote(`الإشعارات ماتقفلتش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setBusy(false);
    }
  }

  if (state === "unknown") return null;

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {state === "on" ? (
        <button type="button" onClick={() => void disable()} disabled={busy} className="rounded-xl px-3 py-2 text-sm font-bold" style={{ border: "1px solid var(--line, #e5e8ee)" }}>
          {busy ? "بنقفل…" : "اقفل الإشعارات"}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void enable()}
          disabled={busy || state === "unsupported" || state === "denied"}
          className="rounded-xl px-3 py-2 text-sm font-bold"
          style={{ background: "var(--surface-card)", color: "var(--text-primary)", border: "1px solid var(--border-default)", opacity: busy || state === "unsupported" || state === "denied" ? 0.5 : 1 }}
        >
          {busy ? "بنشغّل…" : "شغّل الإشعارات على المتصفح ده"}
        </button>
      )}
      {state === "denied" && <span className="text-xs text-muted">المتصفح رافض الإشعارات — لازم تسمحي بيها من إعدادات الموقع.</span>}
      {state === "unsupported" && <span className="text-xs text-muted">المتصفح ده مش بيدعم الإشعارات.</span>}
      {note && <span className="text-xs text-muted">{note}</span>}
    </div>
  );
}
