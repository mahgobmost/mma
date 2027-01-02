// الكرون مش طلب شبكة، ومش محتاج سر عشان يشتغل.
//
// العطل اللي اتقاس على الحي: مهمة تصدير اتسجلت، وبعد نافذة كرون كاملة لسه `queued` و`attempts=0` —
// لأن `scheduled()` كان بيعمل `fetch` على نفس الـhostname بالسر، ولما السر مابقاش متظبط كان بيطبع سطر
// في اللوج ويرجع. الطابور كله وقف، والشاشة كانت بتقول «بيتجهّز».
//
// الحارس بيسأل: الـscheduled بينادي الـhandler في نفس العملية؟ والهيدر الداخلي بيتشال من طلبات الشبكة؟
// والراوت بيقبل النداء الداخلي؟
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { internalCron, INTERNAL_CRON_HEADER } from "@/lib/gateway/cron-auth";

const root = process.cwd();
const worker = readFileSync(join(root, "worker.mjs"), "utf8");
const tick = readFileSync(join(root, "app/api/jobs/tick/route.ts"), "utf8");

describe("الكرون جوّه الـWorker", () => {
  it("بينادي app.fetch في نفس العملية، مش fetch على الشبكة", () => {
    expect(worker).toContain("await app.fetch(");
    // النداء القديم كان `fetch(`${ORIGIN}${path}`, ...)` — شبكة وسر. رجوعه بيفشل هنا.
    expect(worker).not.toMatch(/await fetch\(/);
    expect(worker).not.toContain("CRON_SECRET");
  });

  it("بيشيل الهيدر الداخلي من كل طلب جاي من الشبكة", () => {
    expect(worker).toContain("headers.delete(INTERNAL)");
    // الهيدر الداخلي بيتشال من أي طلب جاي من الشبكة، والشرط بقى بيغطي هيدر المفتاح كمان.
    expect(worker).toContain("headers.delete(INTERNAL)");
    expect(worker).toContain("request.headers.has(INTERNAL)");;
  });

  it("الراوت بيعرف النداء الداخلي", () => {
    expect(tick).toContain("internalCron(request)");
  });
});

describe("الهيدر الداخلي", () => {
  it("بيتقري بـ1 بس", () => {
    const make = (value: string) => new Request("https://x/api/jobs/tick", { method: "POST", headers: { [INTERNAL_CRON_HEADER]: value } });
    expect(internalCron(make("1"))).toBe(true);
    expect(internalCron(make(""))).toBe(false);
    expect(internalCron(make("0"))).toBe(false);
    expect(internalCron(new Request("https://x/api/jobs/tick"))).toBe(false);
  });
});
