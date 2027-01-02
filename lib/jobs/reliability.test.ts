import { describe, expect, it } from "vitest";
import { afterFailure, classifyFailure, deadSummary, fairNext, MAX_REPLAYS, nextJob, replayPlan, STARVATION_MINUTES, type Job } from "./queue";

const now = new Date("2027-01-02T06:00:00Z");
type WsJob = Job & { workspace_id: string };
const job = (over: Partial<WsJob> = {}): WsJob => ({
  id: "j1", kind: "report", status: "queued", priority: 100, attempts: 0, max_attempts: 3,
  run_after: "2027-01-02T05:00:00Z", created_at: "2027-01-02T05:00:00Z", workspace_id: "ws-a", ...over,
});

describe("الـDLQ: إمتى الشغلانة بتموت", () => {
  it("نوع مفيش له handler بيموت فورًا — مش بعد ٣ محاولات", () => {
    const verdict = classifyFailure(job({ attempts: 0 }), "no_handler:unknown_kind");
    expect(verdict).toEqual({ dead: true, reason: "no_handler" });
    const after = afterFailure(job({ attempts: 0 }), now, "no_handler:unknown_kind");
    expect(after.status).toBe("dead");
    expect(after.dead_reason).toBe("no_handler");
    expect(after.attempts).toBe(1);
  });

  it("payload بايظ بيموت فورًا", () => {
    expect(classifyFailure(job(), "payload_invalid:missing_project")).toEqual({ dead: true, reason: "payload_invalid" });
  });

  it("فشل عادي بيتعاد لحد آخر محاولة وبعدها dead بـattempts_exhausted", () => {
    expect(classifyFailure(job({ attempts: 0 }), "boom")).toEqual({ dead: false, reason: null });
    expect(classifyFailure(job({ attempts: 1 }), "boom")).toEqual({ dead: false, reason: null });
    const last = afterFailure(job({ attempts: 2, max_attempts: 3 }), now, "boom");
    expect(last.status).toBe("dead");
    expect(last.dead_reason).toBe("attempts_exhausted");
    expect(last.attempts).toBe(3);
    expect(last.dead_at).toBe(now.toISOString());
  });

  it("إعادة المحاولة العادية بتفضل queued بفاصل متزايد", () => {
    const after = afterFailure(job({ attempts: 0 }), now, "boom");
    expect(after.status).toBe("queued");
    // backoffSeconds(1) = 30 × 4 = ١٢٠ ثانية
    expect(after.run_after).toBe(new Date(now.getTime() + 120_000).toISOString());
  });
});

describe("الـDLQ: الإعادة", () => {
  it("إعادة شغلانة ميتة بترجّعها queued بمحاولات صفر وعدّاد إعادات", () => {
    const plan = replayPlan(job({ status: "dead" }), now, 0);
    expect(plan.ok).toBe(true);
    if (plan.ok) {
      expect(plan.update).toMatchObject({ status: "queued", attempts: 0, replays: 1, dead_reason: null, dead_at: null });
    }
  });

  it("سقف الإعادات بيمنع الحلقة", () => {
    const plan = replayPlan(job({ status: "dead" }), now, MAX_REPLAYS);
    expect(plan).toEqual({ ok: false, reason: "replay_limit" });
  });

  it("شغلانة مش ميتة ما بتتعادش", () => {
    expect(replayPlan(job({ status: "queued" }), now, 0)).toEqual({ ok: false, reason: "not_dead" });
  });

  it("الملخّص بيعد كل سبب لوحده", () => {
    const summary = deadSummary([{ dead_reason: "no_handler" }, { dead_reason: "no_handler" }, { dead_reason: "attempts_exhausted" }]);
    expect(summary).toEqual({ no_handler: 2, attempts_exhausted: 1, payload_invalid: 0, replay_limit: 0 });
  });
});

describe("العدالة بين المساحات", () => {
  it("الاختيار القديم بيجوّع المساحة الصغيرة (الدليل على العطل)", () => {
    const queue = [
      ...Array.from({ length: 30 }, (_, i) => job({ id: `a${i}`, workspace_id: "ws-a", created_at: `2027-01-02T05:${String(i).padStart(2, "0")}:00Z` })),
      job({ id: "b0", workspace_id: "ws-b", created_at: "2027-01-02T05:40:00Z" }),
      job({ id: "c0", workspace_id: "ws-c", created_at: "2027-01-02T05:41:00Z" }),
    ];
    // كل الدورة بتشيل المختار وتكمّل: القديم بياخد ٣٠ شغلانة من A قبل أول شغلانة من B.
    const remaining = queue.slice();
    const ran: string[] = [];
    for (let tick = 0; tick < 30; tick += 1) {
      const picked = nextJob(remaining, now);
      if (!picked) break;
      ran.push((picked as WsJob).workspace_id);
      remaining.splice(remaining.findIndex((row) => row.id === picked.id), 1);
    }
    expect(ran.filter((ws) => ws === "ws-b").length).toBe(0);
    expect(ran.filter((ws) => ws === "ws-a").length).toBe(30);
  });

  it("العادل بيوزّع: أول ٣ دورات بتاخد مساحة من كل واحدة", () => {
    const queue = [
      ...Array.from({ length: 30 }, (_, i) => job({ id: `a${i}`, workspace_id: "ws-a", created_at: `2027-01-02T05:${String(i).padStart(2, "0")}:00Z` })),
      job({ id: "b0", workspace_id: "ws-b", created_at: "2027-01-02T05:40:00Z" }),
      job({ id: "c0", workspace_id: "ws-c", created_at: "2027-01-02T05:41:00Z" }),
    ];
    const remaining = queue.slice();
    const served: Record<string, number> = {};
    const ran: string[] = [];
    for (let tick = 0; tick < 30; tick += 1) {
      const picked = fairNext(remaining, now, served);
      if (!picked) break;
      const ws = (picked as WsJob).workspace_id;
      ran.push(ws);
      served[ws] = (served[ws] ?? 0) + 1;
      remaining.splice(remaining.findIndex((row) => row.id === picked.id), 1);
    }
    expect(ran.slice(0, 3).sort()).toEqual(["ws-a", "ws-b", "ws-c"]);
    const share = { a: ran.filter((ws) => ws === "ws-a").length, b: ran.filter((ws) => ws === "ws-b").length, c: ran.filter((ws) => ws === "ws-c").length };
    expect(share.b).toBe(1);
    expect(share.c).toBe(1);
    expect(share.a).toBe(28);
    // وأول خدمة لـB كانت في أول ٣ دورات — مش بعد ٣٠.
    expect(ran.indexOf("ws-b")).toBeLessThan(3);
  });

  it("حارس التجويع: مساحة مستنية أكتر من ١٠ دقايق بتقفز حتى لو «أقل خدمة» غيرها", () => {
    const starvingJob = job({ id: "old-b", workspace_id: "ws-b", created_at: new Date(now.getTime() - (STARVATION_MINUTES + 2) * 60_000).toISOString() });
    const busy = Array.from({ length: 5 }, (_, i) => job({ id: `a${i}`, workspace_id: "ws-a", created_at: new Date(now.getTime() - 60_000).toISOString() }));
    // ws-a اشتغلت مرة واحدة بس (أقل خدمة)، وws-b صفر — بس ws-b مستنية ١٢ دقيقة.
    const picked = fairNext([...busy, starvingJob], now, { "ws-a": 1 });
    expect(picked?.id).toBe("old-b");
  });
});
