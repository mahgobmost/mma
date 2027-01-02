import { describe, expect, it } from "vitest";
import { endpointVerdict, eventsVerdict, eventBody, secretHint, secretLooksValid, SUBSCRIBABLE_EVENTS } from "./endpoints";

// قواعد العنوان والحدث والسر — كل واحدة ليها سبب، وكل سبب ليه تست.
describe("عنوان الـendpoint", () => {
  it("https عادي بيعدّي", () => {
    expect(endpointVerdict("https://shop.example.com/hooks/orders").ok).toBe(true);
  });

  it("http بيترفض — الجسم بيمشي مكشوف", () => {
    const verdict = endpointVerdict("http://shop.example.com/hook");
    expect(verdict.ok).toBe(false);
    expect(verdict).toMatchObject({ reason: "url_not_https" });
  });

  it("العناوين الداخلية بتترفض (SSRF)", () => {
    for (const url of [
      "https://localhost/hook",
      "https://127.0.0.1/hook",
      "https://10.1.2.3/hook",
      "https://192.168.1.9/hook",
      "https://172.20.0.4/hook",
      "https://169.254.169.254/latest/meta-data",
      "https://api.internal/hook",
      "https://box.local/hook",
      "https://[::1]/hook",
    ]) {
      expect(endpointVerdict(url).ok, url).toBe(false);
    }
  });

  it("يوزر/باسورد في العنوان بيترفض", () => {
    expect(endpointVerdict("https://user:pass@shop.example.com/hook")).toMatchObject({ reason: "url_has_credentials" });
  });

  it("الفاضي والمكسور بيترفضوا برسالة", () => {
    expect(endpointVerdict("")).toMatchObject({ reason: "url_missing" });
    expect(endpointVerdict("not a url")).toMatchObject({ reason: "url_invalid" });
  });
});

describe("الأحداث", () => {
  it("حدث معروف بيعدّي", () => {
    const verdict = eventsVerdict(["landing.order.created"]);
    expect(verdict).toEqual({ ok: true, events: ["landing.order.created"] });
  });

  it("حدث مجهول بيتشال، والتكرار بيتلم", () => {
    const verdict = eventsVerdict(["landing.order.created", "landing.order.created", "order.deleted"]);
    expect(verdict).toEqual({ ok: true, events: ["landing.order.created"] });
  });

  it("مفيش حدث = مرفوض، مش endpoint بيسمع ولا حاجة", () => {
    expect(eventsVerdict([]).ok).toBe(false);
    expect(eventsVerdict(["nope"]).ok).toBe(false);
    expect(eventsVerdict(null).ok).toBe(false);
  });

  it("الاختبار مش حدث بيتشترك فيه", () => {
    expect(SUBSCRIBABLE_EVENTS).not.toContain("test.ping");
  });
});

describe("السر", () => {
  it("الشكل: whsec_ و٦٤ حرف hex", () => {
    expect(secretLooksValid(`whsec_${"a".repeat(64)}`)).toBe(true);
    expect(secretLooksValid("whsec_short")).toBe(false);
    expect(secretLooksValid(`sk_${"a".repeat(64)}`)).toBe(false);
  });

  it("المعروض بعد الإنشاء أول ١٢ حرف بس", () => {
    const secret = `whsec_${"0123456789abcdef".repeat(4)}`;
    const hint = secretHint(secret);
    expect(hint.startsWith("whsec_01234567")).toBe(true);
    expect(hint.includes(secret.slice(14))).toBe(false);
  });
});

describe("جسم الحدث", () => {
  it("event_id حتمي جوه الجسم — المستقبِل يرمي المكرر", () => {
    const body = eventBody("landing.order.created", "order:abc", { order_no: 12 });
    expect(JSON.parse(body)).toEqual({ event: "landing.order.created", event_id: "order:abc", data: { order_no: 12 } });
  });
});
