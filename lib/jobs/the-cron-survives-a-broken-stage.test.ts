// الحارس: مرحلة فاشلة في الكرون ما تقتلش الكرون كله.
//
// اتقاس على الحي: بعد نشر، ولا مهمة بدأت في النظام كله — المهام قعدت `queued` والدنيا ساكتة. السبب
// المرجّح إن أول مرحلة في `scheduled()` (`/api/schedules/tick`) رمت استثناء، والاستثناء طلع من الدالة
// قبل ما أي tick يتنفّذ، فمفيش لوج ومفيش شغل. المراحل بقت في try/catch لوحدها، والفشل بيتكتب في اللوج.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const worker = readFileSync(join(process.cwd(), "worker.mjs"), "utf8");

describe("الكرون بيكمّل لو مرحلة فشلت", () => {
  it("مرحلة الجداول في try/catch وبيكتب الفشل", () => {
    expect(worker).toMatch(/try \{\s*const schedules = await callInternal\("\/api\/schedules\/tick"/);
    expect(worker).toContain("schedules_failed");
  });

  it("كل tick في try/catch، والفشل بيكمّل مش بيوقف", () => {
    expect(worker).toMatch(/try \{\s*last = await callInternal\("\/api\/jobs\/tick"/);
    expect(worker).toContain("tick_failed");
    expect(worker).toMatch(/tick_failed[\s\S]{0,200}continue;/);
  });

  it("اللوج بيقول آخر رد، مش بس العدّاد", () => {
    expect(worker).toContain("last=${");
  });

  it("الطابور بيصحى بالجدول المثبت إنه بينفّذ (٥ دقايق)", () => {
    expect(worker).toContain("async scheduled(");
    const wrangler = readFileSync(join(process.cwd(), "wrangler.jsonc"), "utf8");
    // كل دقيقة اتجرّب واتشال: مفيش دليل إنه بيتنفّذ، و«سريع ومش شغّال» أسوأ من «بطيء وشغّال».
    expect(wrangler).toContain('"*/5 * * * *"');
  });
});
