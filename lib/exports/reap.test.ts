// حارس المهلة: مهمة تصدير عدّت 10 دقايق بلا تقدّم بتتقفل — مش بتفضل `running` للأبد.
//
// على الحي كانت فيه 4 مهام `running` من 19:40–20:21. السبب إن القفل كان بيحصل بس لو حد قرا المهمة،
// ومحدش بيقرا مهمة نسيها صاحبها. الحارس ده بيشتغل في الدورة، مش على القراءة.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REAP_AFTER_MS, reapDue } from "./reap";

const root = process.cwd();
const now = new Date("2027-01-02T00:00:00.000Z");
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

describe("حكم المهلة", () => {
  it("الحد 10 دقايق", () => {
    expect(REAP_AFTER_MS).toBe(10 * 60 * 1000);
  });

  it("9 دقايق مش مستحقة، و10 مستحقة", () => {
    expect(reapDue({ status: "running", lastProgressAt: ago(9 * 60 * 1000), now }).due).toBe(false);
    expect(reapDue({ status: "running", lastProgressAt: ago(10 * 60 * 1000), now }).due).toBe(true);
  });

  it("بترجع عدد الدقايق اللي عدّت", () => {
    const verdict = reapDue({ status: "running", lastProgressAt: ago(47 * 60 * 1000), now });
    expect(verdict.due).toBe(true);
    if (verdict.due) expect(verdict.minutes).toBe(47);
  });

  it("`queued` بلا بداية بتتحسب مستحقة", () => {
    expect(reapDue({ status: "queued", lastProgressAt: null, now }).due).toBe(true);
  });

  it("المهمة اللي خلصت أو فشلت أو اتوقفت مش من شغل الكنس", () => {
    for (const status of ["done", "failed", "canceled"]) {
      expect(reapDue({ status, lastProgressAt: ago(120 * 60 * 1000), now }).due).toBe(false);
    }
  });

  it("تاريخ مش مقروء = مستحقة، مش «مستنية للأبد»", () => {
    expect(reapDue({ status: "running", lastProgressAt: "مش تاريخ", now }).due).toBe(true);
  });
});

describe("الكنس متوصل بالدورة", () => {
  const tick = readFileSync(join(root, "app/api/jobs/tick/route.ts"), "utf8");
  const reap = readFileSync(join(root, "lib/exports/reap.ts"), "utf8");

  it("الدورة بتنادي الكنس، والرد بيقول اتقفل كام", () => {
    expect(tick).toContain("reapStalledExports(");
    expect(tick).toContain("reaped");
    expect(tick).toContain("chunksCleared");
  });

  it("الكنس مابيوقفش الدورة لو باظ", () => {
    expect(tick).toContain("jobs/tick: reap_failed");
  });

  it("القفل والمسح بعدد الحالات مش بعدد المهام — والرسالة بتفرّق بين الطابور والتشغيل", () => {
    // الحارس بيقيس المعنى: القفل بيتنده مرة لكل **حالة** (طابور/تشغيل)، مش مرة لكل مهمة، ومسح الدفعات
    // نداء واحد. اللي بيمنع اللف على المهام هو الشرط التاني — مش اسم متغيّر.
    const closes = reap.match(/\.from\("jobs"\)\s*\n?\s*\.update\(/g) ?? [];
    expect(closes.length).toBeGreaterThan(0);
    expect(closes.length).toBeLessThanOrEqual(2);
    expect(reap).toContain('.delete().in("job_id", reaped)');
    expect(reap).toContain("timeout:");
    expect(reap).toContain("reapMessage");
    expect(reap).not.toMatch(/for \([^)]*\)[^{]*\{[^}]*await sb/);
  });

  it("المهمة اللي في الطابور مابتتقفلش بمهلة التشغيل", () => {
    // ٢٩ دقيقة في الطابور اتقاست على الحي قبل ما تتاخد — الكنس قتلها بعد ١٠. المهلة أطول من كده.
    const queued = reapDue({ status: "queued", lastProgressAt: ago(10 * 60 * 1000), now });
    expect(queued.due).toBe(false);
    const stillWaiting = reapDue({ status: "queued", lastProgressAt: ago(60 * 60 * 1000), now });
    expect(stillWaiting.due).toBe(true);
    expect(stillWaiting.due && stillWaiting.waiting).toBe(true);
  });
});

describe("الشاشة بتصدّر بالمهمة", () => {
  const page = readFileSync(join(root, "app/reports/sales/page.tsx"), "utf8");

  it("بتسجّل مهمة، بتتابع رقمها، وبتنزّل", () => {
    expect(page).toContain('method: "POST"');
    expect(page).toContain("/api/reports/sales/export?");
    expect(page).toContain("?job=${encodeURIComponent(job)}");
    expect(page).toContain("saveExport(");
  });

  it("بتقول التقدّم برقم، وبتوقف المتابعة عند الفشل", () => {
    expect(page).toContain("بيتجهّز — ");
    expect(page).toContain("setError(state.message ||");
    expect(page).toContain("tries > 60");
    expect(page).toContain("stopPoll()");
  });

  it("فيها زرار إيقاف", () => {
    expect(page).toContain("وقّف التصدير");
    expect(page).toContain('method: "DELETE"');
  });
});
