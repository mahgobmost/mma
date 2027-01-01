// الحارس: الحد اليومي بيرفض عند الحد بالظبط — ٤٩٩ بيعدّي، ٥٠٠ بيرفض، ٥٠١ بيرفض.
//
// القياس الحي لحد ٥٠٠ نداء مش عملي على مساحة مشتركة (٥٠٠ نداء × ٢ ث = ربع ساعة، وبيوقف شغل تاني على
// نفس المساحة). الاختبار ده بيثبت السلوك عند الحد نفسه، والقياس الحي بيثبت إن العدّاد شايف النداءات.
import { describe, expect, it } from "vitest";
import { DAILY_REQUEST_LIMIT, canSpendRequest, dailyLimitState, dailySpendRefusal } from "./limits";

describe("الحد اليومي عند الحد", () => {
  it("lets the last allowed call through and refuses the one after it", () => {
    expect(canSpendRequest(dailyLimitState(DAILY_REQUEST_LIMIT - 1))).toBe(true);
    expect(canSpendRequest(dailyLimitState(DAILY_REQUEST_LIMIT))).toBe(false);
    expect(canSpendRequest(dailyLimitState(DAILY_REQUEST_LIMIT + 1))).toBe(false);
  });

  it("the refusal carries the number it stopped at, in the sentence", () => {
    const refusal = dailySpendRefusal(dailyLimitState(DAILY_REQUEST_LIMIT));
    expect(refusal).not.toBeNull();
    expect(refusal?.code).toBe("daily_limit_reached");
    expect(refusal?.message).toContain(String(DAILY_REQUEST_LIMIT));
    expect(refusal?.used).toBe(DAILY_REQUEST_LIMIT);
  });

  it("one call before the limit is still allowed, with no refusal sentence", () => {
    expect(dailySpendRefusal(dailyLimitState(DAILY_REQUEST_LIMIT - 1))).toBeNull();
  });

  it("a batch that would cross the limit is refused before it starts", () => {
    expect(canSpendRequest(dailyLimitState(DAILY_REQUEST_LIMIT - 2), 3)).toBe(false);
    expect(canSpendRequest(dailyLimitState(DAILY_REQUEST_LIMIT - 2), 2)).toBe(true);
  });
});
