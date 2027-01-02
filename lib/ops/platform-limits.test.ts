import { describe, expect, it } from "vitest";
import {
  CAP_PCT,
  PLATFORM_LIMITS,
  WARN_PCT,
  classify,
  isWriteMethod,
  limitsFromEnv,
  pctOf,
  refusalBody,
  shouldRefuse,
} from "./platform-limits";

describe("حدود المنصة", () => {
  it("السقف اللي بنقيس عليه هو ١٠٠ ألف طلب في اليوم", () => {
    expect(PLATFORM_LIMITS.requestsPerDay).toBe(100_000);
  });

  it("النسبة بتتحسب، والمدخل الغريب بيرجع «مش عارف» مش صفر", () => {
    expect(pctOf(50_000, 100_000)).toBe(50);
    expect(pctOf(98_400, 100_000)).toBe(98.4);
    expect(pctOf(0, 100_000)).toBe(0);
    // مش عارف ≠ صفر: الصفر معناه «مفيش استخدام»، ودي حالة مختلفة عن قراءة فشلت.
    expect(pctOf(Number.NaN, 100_000)).toBeNull();
    expect(pctOf(10, 0)).toBeNull();
    expect(pctOf(-1, 100_000)).toBeNull();
  });

  it("التصنيف على الحدود بالحرف", () => {
    expect(classify(0)).toBe("ok");
    expect(classify(WARN_PCT - 0.1)).toBe("ok");
    expect(classify(WARN_PCT)).toBe("warn");
    expect(classify(CAP_PCT - 0.1)).toBe("warn");
    expect(classify(CAP_PCT)).toBe("cap");
    expect(classify(140)).toBe("cap");
    expect(classify(null)).toBe("unmeasured");
  });

  it("الكتابة هي كل حاجة مش قراءة", () => {
    expect(isWriteMethod("GET")).toBe(false);
    expect(isWriteMethod("head")).toBe(false);
    expect(isWriteMethod("OPTIONS")).toBe(false);
    expect(isWriteMethod("POST")).toBe(true);
    expect(isWriteMethod("patch")).toBe(true);
    expect(isWriteMethod("DELETE")).toBe(true);
  });

  it("عند السقف: الكتابة بتترفض والقراءة بتعدّي", () => {
    expect(shouldRefuse("cap", "POST")).toBe(true);
    expect(shouldRefuse("cap", "GET")).toBe(false);
    // التحذير مش رفض، وغير المقيس مش رفض.
    expect(shouldRefuse("warn", "POST")).toBe(false);
    expect(shouldRefuse("ok", "POST")).toBe(false);
    expect(shouldRefuse("unmeasured", "POST")).toBe(false);
  });

  it("جسم الرفض بيقول الأرقام وإمتى يرجع", () => {
    const body = JSON.parse(refusalBody(98_500, 100_000)) as Record<string, unknown>;
    expect(body.ok).toBe(false);
    expect(body.code).toBe("platform_daily_limit");
    expect(body.used).toBe(98_500);
    expect(body.limit).toBe(100_000);
    expect(String(body.message)).toContain("١٢ بالليل UTC");
    expect(String(body.resets)).toContain("منتصف الليل UTC");
  });

  it("الإعداد الناقص بيتسمّى بالاسم، والقيمة الفاضية مش إعداد", () => {
    const empty = limitsFromEnv({});
    expect(empty.measured).toBe(false);
    expect(empty.missing).toEqual(["CF_ACCOUNT_ID", "CF_API_TOKEN"]);
    expect(empty.requestsPerDay).toBe(PLATFORM_LIMITS.requestsPerDay);

    const blank = limitsFromEnv({ CF_ACCOUNT_ID: "  ", CF_API_TOKEN: "" });
    expect(blank.measured).toBe(false);
    expect(blank.missing).toContain("CF_API_TOKEN");

    const full = limitsFromEnv({ CF_ACCOUNT_ID: "a".repeat(32), CF_API_TOKEN: "t" });
    expect(full.measured).toBe(true);
    expect(full.missing).toEqual([]);
    expect(full.scriptName).toBe("mma");
  });

  it("السقف بيتغيّر من البيئة، والقيمة الغلط بترجع للأصل مش لـNaN", () => {
    expect(limitsFromEnv({ PLATFORM_REQUESTS_PER_DAY: "200000" }).requestsPerDay).toBe(200_000);
    expect(limitsFromEnv({ PLATFORM_REQUESTS_PER_DAY: "كلام" }).requestsPerDay).toBe(PLATFORM_LIMITS.requestsPerDay);
    expect(limitsFromEnv({ PLATFORM_REQUESTS_PER_DAY: "-5" }).requestsPerDay).toBe(PLATFORM_LIMITS.requestsPerDay);
  });
});
