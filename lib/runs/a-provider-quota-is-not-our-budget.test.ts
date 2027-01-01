// الحارس: حصة المزوّد مش كوتتنا.
//
// نص خام من `stage_calls.error_text` على الحي: «4006: you have used up your daily free allocation of
// 10,000 neurons…». الرن كان بيرجع «الكوتة خلصت عند المرحلة 1 من 20» — فالتاجر يدوّر في ميزانية منظمته
// وهي NULL (يعني بلا سقف أصلًا). النوعين بيتفصلوا: كود `provider_quota` ورسالة تقول المزوّد، والرن
// بيقف `paused_approval` قابل للاستكمال، ومفيش إعادة محاولة على رفض المزوّد.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isProviderQuota, isQuotaError, PROVIDER_QUOTA_MESSAGE } from "@/lib/ai/limits";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const CLOUDFLARE = "4006: you have used up your daily free allocation of 10,000 neurons, please upgrade";

describe("حصة المزوّد", () => {
  it("رسالة Cloudflare بتتعرف على إنها حصة مزوّد", () => {
    expect(isProviderQuota(CLOUDFLARE)).toBe(true);
    expect(isQuotaError(CLOUDFLARE)).toBe(true);
  });

  it("رسالة rate limit عادية مش حصة مزوّد", () => {
    expect(isProviderQuota("429 rate limit reached")).toBe(false);
  });

  it("الرسالة بتقول المزوّد، مش كوتتنا", () => {
    expect(PROVIDER_QUOTA_MESSAGE).toContain("مزوّد");
    expect(PROVIDER_QUOTA_MESSAGE).not.toContain("الكوتة خلصت");
  });

  it("الـexecute بيرجّع السبب المنفصل", () => {
    const execute = read("lib/runs/execute.ts");
    expect(execute).toContain('reason: "provider_quota"');
    expect(execute.indexOf("isProviderQuota(message)")).toBeLessThan(execute.indexOf("isQuotaError(message)"));
  });

  it("الراوت بيوقف الرن paused بكود provider_quota", () => {
    const route = read("app/api/runs/route.ts");
    expect(route).toContain('code: "provider_quota"');
    expect(route).toContain('status: "paused_approval"');
    // وقيد المرحلة مالوش `paused`: بنستخدم `flagged` بالسبب، مش بنلوي القيد.
    expect(route).not.toContain('run_stages").update({ status: "paused"');
  });

  it("رفض المزوّد مابيتعادش", () => {
    // `shouldRetryStage` بيعيد `needs_retry` بس، و`provider_quota` بيرجع `failed` — فمفيش إعادة.
    const retry = read("lib/runs/retry.ts");
    expect(retry).toContain('if (status !== "needs_retry") return false;');
  });
});
