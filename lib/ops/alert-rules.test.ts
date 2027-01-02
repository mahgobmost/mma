import { describe, expect, it } from "vitest";
import { evaluate, summarize, unmeasured, type Metrics } from "./alert-rules";

const quiet: Metrics = {
  ordersLastHour: 3,
  ordersPrevHour: 3,
  failedJobsLastHour: 0,
  stuckRuns: 0,
  errorEventsLastHour: 0,
  schemaChecked: 40,
  platformPct: 12,
  lastBackupAgeHours: 6,
};

describe("قواعد التنبيه", () => {
  it("الوضع الهادي مابيولّدش تنبيه", () => {
    expect(evaluate(quiet)).toEqual([]);
    expect(summarize(evaluate(quiet), quiet)).toContain("alerts=0");
  });

  it("الرقم الغايب مش تنبيه ومش «تمام»", () => {
    const blind: Metrics = {
      ordersLastHour: null,
      ordersPrevHour: null,
      failedJobsLastHour: null,
      stuckRuns: null,
      errorEventsLastHour: null,
      schemaChecked: null,
      platformPct: null,
      lastBackupAgeHours: null,
    };
    expect(evaluate(blind)).toEqual([]);
    expect(unmeasured(blind)).toHaveLength(8);
    expect(summarize(evaluate(blind), blind)).toContain("unmeasured=ordersLastHour");
  });

  it("رن واقف = critical، والرقم في العنوان", () => {
    const alerts = evaluate({ ...quiet, stuckRuns: 2 });
    expect(alerts[0]?.key).toBe("stuck_runs");
    expect(alerts[0]?.severity).toBe("critical");
    expect(alerts[0]?.title).toContain("2");
  });

  it("مهام فاشلة: ٤ مش تنبيه، ٥ تنبيه", () => {
    expect(evaluate({ ...quiet, failedJobsLastHour: 4 })).toEqual([]);
    expect(evaluate({ ...quiet, failedJobsLastHour: 5 })[0]?.key).toBe("failed_jobs");
  });

  it("فحص سكيما بيرجع صفر = عطل، مش هدوء", () => {
    const alerts = evaluate({ ...quiet, schemaChecked: 0 });
    expect(alerts[0]?.key).toBe("schema_check_dead");
    expect(alerts[0]?.severity).toBe("critical");
  });

  it("حجم الأخطاء: تحذير عند ٢٠ وخطورة عند ١٠٠", () => {
    expect(evaluate({ ...quiet, errorEventsLastHour: 19 })).toEqual([]);
    expect(evaluate({ ...quiet, errorEventsLastHour: 20 })[0]?.severity).toBe("warning");
    expect(evaluate({ ...quiet, errorEventsLastHour: 100 })[0]?.severity).toBe("critical");
  });

  it("حد المنصة: تحذير ٩٠٪ وخطورة ٩٨٪", () => {
    expect(evaluate({ ...quiet, platformPct: 89 })).toEqual([]);
    expect(evaluate({ ...quiet, platformPct: 90 })[0]?.severity).toBe("warning");
    expect(evaluate({ ...quiet, platformPct: 98 })[0]?.severity).toBe("critical");
  });

  it("نسخة قديمة: ٣٠ ساعة عادي، ٣١ خطورة", () => {
    expect(evaluate({ ...quiet, lastBackupAgeHours: 30 })).toEqual([]);
    expect(evaluate({ ...quiet, lastBackupAgeHours: 31 })[0]?.key).toBe("backup_stale");
  });

  it("الأوردرات وقفت بعد ما كانت شغالة = تحذير، والرقمين في العنوان", () => {
    const alerts = evaluate({ ...quiet, ordersLastHour: 0, ordersPrevHour: 9 });
    expect(alerts[0]?.key).toBe("orders_stopped");
    expect(alerts[0]?.title).toContain("9");
  });

  it("صفر أوردر في متجر صغير (٣ قبلها) مش تنبيه — الهدوء مش عطل", () => {
    expect(evaluate({ ...quiet, ordersLastHour: 0, ordersPrevHour: 3 })).toEqual([]);
  });

  it("أكتر من تنبيه مع بعض: الملخص بياخد أعلى خطورة", () => {
    const alerts = evaluate({ ...quiet, stuckRuns: 1, platformPct: 95 });
    expect(alerts).toHaveLength(2);
    const line = summarize(alerts, { ...quiet, stuckRuns: 1, platformPct: 95 });
    expect(line).toContain("worst=critical");
    expect(line).toContain("platform_cap");
  });
});
