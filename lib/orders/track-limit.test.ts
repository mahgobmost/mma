import { describe, expect, it } from "vitest";
import { TRACK_LIMIT_PER_HOUR, trackVerdict } from "./track-limit";

describe("حد تتبع الأوردر", () => {
  it("تحت الحد بيعدي", () => {
    expect(trackVerdict({ count: 3, counted: true }).allowed).toBe(true);
  });
  it("عند الحد بيترفض برسالة مفهومة", () => {
    const verdict = trackVerdict({ count: TRACK_LIMIT_PER_HOUR, counted: true });
    expect(verdict.allowed).toBe(false);
    if (verdict.allowed) return;
    expect(verdict.code).toBe("too_many_lookups");
    expect(verdict.message).toContain("استنى");
  });
  it("عدّاد مش شغال ≠ صفر محاولات — بس مابيدّعيش حماية", () => {
    expect(trackVerdict({ count: null, counted: false }).allowed).toBe(true);
  });
});
