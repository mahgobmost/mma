// تسليم الـwebhooks: استلام الدفعة المستحقة، توقيع، إرسال، وتسجيل النتيجة.
//
// كل حاجة بتلمس الشبكة أو القاعدة بتت Inject: الملف ده بيقرر **الترتيب** والقرارات، والتست بيديه
// دوال مزيفة فيقيس ٣ محاولات، والفواصل، وإن الحدث الواحد مايتبعتش مرتين — من غير شبكة ولا قاعدة.
//
// اللي مش هنا: التشفير (القاعدة) وقفل الصفوف (القاعدة). اللي هنا: إمتى نعيد، وإمتى نقول فشل،
// وإيه اللي بنبعته بالحرف.
import { signPayload } from "@/lib/gateway/webhooks";
import { eventBody, type WebhookEvent } from "@/lib/webhooks/endpoints";

/** أقصى عدد محاولات للتسليم الواحد. بعد كده الصف `failed` — مش ساكت ومش بيعيد للأبد. */
export const MAX_ATTEMPTS = 3;

/** المحاولة الأولى فورًا، وبعدها ٦٠ ثانية، وبعدها ٣٠٠ — فواصل متزايدة. */
export const RETRY_DELAYS_MS = [0, 60_000, 300_000] as const;

/** بعد كده الـendpoint بيتعطّل تلقائيًا (القاعدة بتكتب السبب). */
export const DISABLE_AFTER_FAILURES = 20;

/** مهلة الإرسال: endpoint بطيء مايعلّقش العامل. */
export const SEND_TIMEOUT_MS = 10_000;

export type DueDelivery = {
  id: string;
  endpoint_id: string;
  workspace_id: string;
  event: WebhookEvent;
  event_id: string;
  payload: unknown;
  attempts: number;
  max_attempts: number;
};

export type EndpointRow = { id: string; url: string; active: boolean; disabled_at: string | null };

export type DispatchDeps = {
  /** الصفوف المستحقة، مقفولة في القاعدة (`for update skip locked`) — مش قراية عادية. */
  claim: (limit: number) => Promise<DueDelivery[]>;
  endpoint: (id: string) => Promise<EndpointRow | null>;
  /** السر مفكوك من القاعدة. `null` = السر ضايع/مش مقروء، ومفيش توقيع من غيره. */
  secret: (endpointId: string) => Promise<string | null>;
  send: (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ status: number }>;
  record: (deliveryId: string, ok: boolean, status: number | null, error: string | null) => Promise<unknown>;
  now?: () => number;
};

export type DispatchResult = {
  claimed: number;
  delivered: number;
  retrying: number;
  failed: number;
  skipped: number;
  results: Array<{ id: string; ok: boolean; status: number | null; error: string | null; attempts: number }>;
};

/** الفاصل قبل المحاولة رقم `attempt` (1-based). أول محاولة بلا انتظار. */
export function delayBefore(attempt: number): number {
  return RETRY_DELAYS_MS[Math.min(Math.max(attempt, 1), RETRY_DELAYS_MS.length) - 1] ?? 0;
}

/** بعد المحاولة `attempt`، هيتبقى محاولات؟ (نفس حساب القاعدة، عشان الاتنين مايختلفوش) */
export function willRetry(attempt: number, maxAttempts = MAX_ATTEMPTS): boolean {
  return attempt < maxAttempts;
}

/**
 * بيبعت دفعة واحدة. القرارات:
 * - endpoint متعطّل أو مش موجود → الصف بيتقفل `failed` من غير إرسال (مافيش داعي نبعت لمكان مقفول).
 * - السر مش موجود → `failed` بسبب مكتوب، مش إرسال بلا توقيع (إرسال بلا توقيع = دعوة لأي حد يزوّر).
 * - 2xx → `delivered`. أي حاجة تانية أو استثناء → `record` بالفشل، والقاعدة بتحدد المحاولة الجاية.
 */
export async function dispatchDue(deps: DispatchDeps, limit = 20): Promise<DispatchResult> {
  const due = await deps.claim(limit);
  const result: DispatchResult = { claimed: due.length, delivered: 0, retrying: 0, failed: 0, skipped: 0, results: [] };

  for (const delivery of due) {
    const endpoint = await deps.endpoint(delivery.endpoint_id);
    if (!endpoint || !endpoint.active || endpoint.disabled_at) {
      await deps.record(delivery.id, false, null, "endpoint_disabled");
      result.skipped += 1;
      result.results.push({ id: delivery.id, ok: false, status: null, error: "endpoint_disabled", attempts: delivery.attempts });
      continue;
    }

    const secret = await deps.secret(delivery.endpoint_id);
    if (!secret) {
      await deps.record(delivery.id, false, null, "secret_missing");
      result.skipped += 1;
      result.results.push({ id: delivery.id, ok: false, status: null, error: "secret_missing", attempts: delivery.attempts });
      continue;
    }

    const body = eventBody(delivery.event, delivery.event_id, delivery.payload);
    const timestamp = Math.floor((deps.now?.() ?? Date.now()) / 1000);
    const signature = await signPayload(secret, body, String(timestamp));
    const headers = {
      "Content-Type": "application/json",
      "X-Webhook-Event": delivery.event,
      "X-Webhook-Event-Id": delivery.event_id,
      "X-Webhook-Delivery": delivery.id,
      "X-Webhook-Timestamp": String(timestamp),
      "X-Webhook-Signature": signature,
    };

    let status: number | null = null;
    let error: string | null = null;
    try {
      const response = await deps.send(endpoint.url, { method: "POST", headers, body });
      status = response.status;
      if (status < 200 || status >= 300) error = `HTTP ${status}`;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "فشل الإرسال";
    }

    const ok = error === null;
    await deps.record(delivery.id, ok, status, error);
    const attempts = delivery.attempts + 1;
    if (ok) result.delivered += 1;
    else if (willRetry(attempts, delivery.max_attempts || MAX_ATTEMPTS)) result.retrying += 1;
    else result.failed += 1;
    result.results.push({ id: delivery.id, ok, status, error, attempts });
  }

  return result;
}
