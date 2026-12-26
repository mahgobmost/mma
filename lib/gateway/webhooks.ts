// The gateway's webhooks: a signed event, delivered with retries, and an outcome that is a row.
//
// A webhook that is sent once and forgotten is a webhook nobody can trust. So a delivery carries a
// timestamp and an HMAC over the exact body, retries on a schedule, and returns what happened —
// status, attempts and the last error — instead of a boolean that hides a failure.

export const WEBHOOK_EVENTS = ["run.stage.done", "run.finished", "approval.needed", "landing.order.created"] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export type DeliveryResult = {
  ok: boolean;
  attempts: number;
  status: number | null;
  error: string | null;
};

/** The signature: HMAC-SHA256 over `timestamp.body`, hex. The receiver rebuilds it and compares. */
export async function signPayload(secret: string, body: string, timestamp: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${body}`));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function webhookHeaders(secret: string, body: string, event: WebhookEvent, now = Date.now()): Promise<Record<string, string>> {
  const timestamp = String(Math.floor(now / 1000));
  return {
    "Content-Type": "application/json",
    "X-Webhook-Event": event,
    "X-Webhook-Timestamp": timestamp,
    "X-Webhook-Signature": await signPayload(secret, body, timestamp),
  };
}

export type DeliverDeps = {
  fetch: (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number }>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

/** Attempts, in milliseconds before each try. Four tries over ~15 seconds, then the row says failed. */
export const RETRY_DELAYS_MS = [0, 1_000, 5_000, 9_000];

/**
 * Deliver one event to one endpoint. Every attempt is made against the same signed body: a retry is
 * the same event, not a new one, so the receiver can de-duplicate on the signature.
 */
export async function deliverWebhook(
  endpoint: string,
  event: WebhookEvent,
  payload: unknown,
  secret: string,
  deps: DeliverDeps,
): Promise<DeliveryResult> {
  const body = JSON.stringify({ event, data: payload });
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let attempts = 0;
  let status: number | null = null;
  let error: string | null = null;

  for (const delay of RETRY_DELAYS_MS) {
    if (delay > 0) await sleep(delay);
    attempts += 1;
    try {
      const headers = await webhookHeaders(secret, body, event, deps.now?.() ?? Date.now());
      const response = await deps.fetch(endpoint, { method: "POST", headers, body });
      status = response.status;
      if (response.ok) return { ok: true, attempts, status, error: null };
      error = `HTTP ${response.status}`;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "فشل الإرسال";
    }
  }
  return { ok: false, attempts, status, error };
}

/** Is this a plausible endpoint? Only https, never a loopback or a private address. */
export function endpointAllowed(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local")) return false;
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return false;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
  if (host === "169.254.169.254") return false;
  return true;
}
