import { describe, expect, it } from "vitest";
import { dispatchDue, MAX_ATTEMPTS, delayBefore, willRetry, type DueDelivery, type EndpointRow } from "./dispatch";
import { verify } from "@/lib/webhooks/sign";

// القياس هنا على **القرارات**: كام محاولة، بفواصل قد إيه، وإمتى نقول `failed` — من غير شبكة ولا قاعدة.
// حساب المحاولات والفواصل في القاعدة نفسه مقيس في `scripts/qa-webhooks.mjs` على قاعدة حقيقية.

type Row = DueDelivery & { status: "pending" | "delivered" | "failed"; next_at: number };

/** مخزن مزيف بيطبّق نفس قواعد القاعدة: عدّ محاولة، فاصل ٦٠ ثم ٣٠٠، وبعد ٣ محاولات `failed`. */
function fakeStore(deliveries: Array<Partial<DueDelivery> & { id: string; endpoint_id: string }>) {
  let clock = 1_000_000;
  const rows: Row[] = deliveries.map((row) => ({
    id: row.id,
    endpoint_id: row.endpoint_id,
    workspace_id: row.workspace_id ?? "w1",
    event: row.event ?? "landing.order.created",
    event_id: row.event_id ?? `order:${row.id}`,
    payload: row.payload ?? { order_no: 1 },
    attempts: row.attempts ?? 0,
    max_attempts: row.max_attempts ?? MAX_ATTEMPTS,
    status: "pending",
    next_at: 0,
  }));
  const endpoints = new Map<string, EndpointRow>();
  const sends: Array<{ url: string; body: string; headers: Record<string, string>; at: number }> = [];
  const log: Array<{ id: string; ok: boolean; status: number | null; error: string | null; at: number }> = [];

  return {
    rows,
    sends,
    log,
    endpoint(ep: EndpointRow) {
      endpoints.set(ep.id, ep);
      return this;
    },
    now: () => clock,
    advance(ms: number) {
      clock += ms;
    },
    /** أول وقت مسموح للمحاولة الجاية — التست بيتقدّم ليه بدل ما يستنى. */
    nextDueAt() {
      const pending = rows.filter((row) => row.status === "pending");
      return pending.length ? Math.min(...pending.map((row) => row.next_at)) : null;
    },
    deps(send: (url: string, init: { body: string; headers: Record<string, string> }) => Promise<{ status: number }>) {
      return {
        claim: async (limit: number) =>
          rows
            .filter((row) => row.status === "pending" && row.next_at <= clock)
            .slice(0, limit)
            .map(({ status: _status, next_at: _next, ...rest }) => rest),
        endpoint: async (id: string) => endpoints.get(id) ?? null,
        secret: async (id: string) => (endpoints.get(id) ? "whsec_test_secret_value" : null),
        send: async (url: string, init: { body: string; headers: Record<string, string> }) => {
          sends.push({ url, body: init.body, headers: init.headers, at: clock });
          return send(url, init);
        },
        record: async (id: string, ok: boolean, status: number | null, error: string | null) => {
          const row = rows.find((entry) => entry.id === id)!;
          row.attempts += 1;
          log.push({ id, ok, status, error, at: clock });
          if (ok) {
            row.status = "delivered";
            return;
          }
          if (row.attempts >= row.max_attempts) {
            row.status = "failed";
            return;
          }
          // نفس جدول القاعدة: بعد المحاولة ١ → ٦٠ ثانية، بعد ٢ → ٣٠٠.
          row.next_at = clock + [0, 60_000, 300_000][row.attempts]!;
        },
        now: () => clock,
      };
    },
  };
}

describe("التسليم والمحاولات", () => {
  it("endpoint بيرجع 500 → ٣ محاولات بفواصل 0/60/300 وبعدها failed", async () => {
    const store = fakeStore([{ id: "d1", endpoint_id: "e1" }]).endpoint({ id: "e1", url: "https://shop.example.com/hook", active: true, disabled_at: null });
    const deps = store.deps(async () => ({ status: 500 }));

    const first = await dispatchDue(deps, 10);
    expect(first.claimed).toBe(1);
    expect(first.retrying).toBe(1);

    // الفاصل الأول: ٦٠ ثانية. قبل كده مفيش حاجة مستحقة.
    store.advance(59_000);
    expect((await dispatchDue(deps, 10)).claimed).toBe(0);
    store.advance(1_000);
    const second = await dispatchDue(deps, 10);
    expect(second.claimed).toBe(1);

    // الفاصل التاني: ٣٠٠ ثانية.
    store.advance(299_000);
    expect((await dispatchDue(deps, 10)).claimed).toBe(0);
    store.advance(1_000);
    const third = await dispatchDue(deps, 10);
    expect(third.claimed).toBe(1);
    expect(third.failed).toBe(1);

    expect(store.sends.length).toBe(3);
    const gaps = [store.sends[1]!.at - store.sends[0]!.at, store.sends[2]!.at - store.sends[1]!.at];
    expect(gaps).toEqual([60_000, 300_000]);
    expect(store.rows[0]!.status).toBe("failed");
    expect(store.rows[0]!.attempts).toBe(3);

    // مفيش محاولة رابعة أبدًا.
    store.advance(24 * 60 * 60 * 1000);
    expect((await dispatchDue(deps, 10)).claimed).toBe(0);
  });

  it("200 → تسليم واحد بس، ومفيش إعادة", async () => {
    const store = fakeStore([{ id: "d1", endpoint_id: "e1" }]).endpoint({ id: "e1", url: "https://shop.example.com/hook", active: true, disabled_at: null });
    const deps = store.deps(async () => ({ status: 200 }));
    const result = await dispatchDue(deps, 10);
    expect(result.delivered).toBe(1);
    expect(store.sends.length).toBe(1);
    store.advance(60 * 60 * 1000);
    expect((await dispatchDue(deps, 10)).claimed).toBe(0);
  });

  it("نفس الحدث مرتين → تسليم واحد (الصف التاني مكرر ومش موجود أصلًا)", async () => {
    // القاعدة بتمنع التكرار بقيد `unique (endpoint_id, event_id)`؛ هنا بنقيس إن العامل مايعيدش
    // صف خلص، وإن الصفوف المكررة مش بتتحسب.
    const store = fakeStore([{ id: "d1", endpoint_id: "e1", event_id: "order:abc" }]).endpoint({
      id: "e1",
      url: "https://shop.example.com/hook",
      active: true,
      disabled_at: null,
    });
    const deps = store.deps(async () => ({ status: 200 }));
    await dispatchDue(deps, 10);
    await dispatchDue(deps, 10);
    expect(store.sends.length).toBe(1);
  });

  it("التوقيع اللي بيتبعت بيتحقق بنفس الكود اللي المستقبِل بيستخدمه", async () => {
    const store = fakeStore([{ id: "d1", endpoint_id: "e1", event_id: "order:abc" }]).endpoint({
      id: "e1",
      url: "https://shop.example.com/hook",
      active: true,
      disabled_at: null,
    });
    await dispatchDue(store.deps(async () => ({ status: 200 })), 10);
    const sent = store.sends[0]!;
    const timestamp = Number(sent.headers["X-Webhook-Timestamp"]);
    const header = `t=${timestamp},v1=${sent.headers["X-Webhook-Signature"]}`;
    // `verify` هي اللي المستقبِل بيناديها: نفس الجسم، نفس السر، نفس التوقيت.
    expect(verify(sent.body, header, "whsec_test_secret_value", timestamp)).toEqual({ ok: true, reason: null });
    // وجسم متغيّر بعد التوقيع بيترفض.
    expect(verify(`${sent.body} `, header, "whsec_test_secret_value", timestamp).ok).toBe(false);
    // وسر تاني بيرفض.
    expect(verify(sent.body, header, "whsec_other", timestamp).ok).toBe(false);
  });

  it("endpoint متعطّل → مفيش إرسال، والصف بيتقفل بسبب مكتوب", async () => {
    const store = fakeStore([{ id: "d1", endpoint_id: "e1" }]).endpoint({
      id: "e1",
      url: "https://shop.example.com/hook",
      active: false,
      disabled_at: new Date().toISOString(),
    });
    const result = await dispatchDue(store.deps(async () => ({ status: 200 })), 10);
    expect(store.sends.length).toBe(0);
    expect(result.skipped).toBe(1);
    expect(store.log[0]!.error).toBe("endpoint_disabled");
  });

  it("سر ضايع → مفيش إرسال بلا توقيع", async () => {
    const store = fakeStore([{ id: "d1", endpoint_id: "e1" }]).endpoint({
      id: "e1",
      url: "https://shop.example.com/hook",
      active: true,
      disabled_at: null,
    });
    const deps = { ...store.deps(async () => ({ status: 200 })), secret: async () => null };
    const result = await dispatchDue(deps, 10);
    expect(store.sends.length).toBe(0);
    expect(result.skipped).toBe(1);
    expect(store.log[0]!.error).toBe("secret_missing");
  });

  it("شبكة وقعت (استثناء) بتتحسب فشل مش نجاح", async () => {
    const store = fakeStore([{ id: "d1", endpoint_id: "e1" }]).endpoint({ id: "e1", url: "https://shop.example.com/hook", active: true, disabled_at: null });
    const result = await dispatchDue(store.deps(async () => { throw new Error("connect timeout"); }), 10);
    expect(result.delivered).toBe(0);
    expect(store.log[0]).toMatchObject({ ok: false, status: null, error: "connect timeout" });
  });
});

describe("حساب المحاولة", () => {
  it("delayBefore: 0 / 60 / 300", () => {
    expect([delayBefore(1), delayBefore(2), delayBefore(3)]).toEqual([0, 60_000, 300_000]);
  });

  it("willRetry: ٣ محاولات وبس", () => {
    expect(willRetry(1)).toBe(true);
    expect(willRetry(2)).toBe(true);
    expect(willRetry(3)).toBe(false);
  });
});
