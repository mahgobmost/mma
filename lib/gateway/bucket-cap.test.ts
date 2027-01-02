import { describe, expect, it } from "vitest";
import { capBuckets, take, type BucketState } from "./rate-limit";

const state = (resetAt: number): BucketState => ({ count: 1, resetAt });

describe("سقف الدلاء", () => {
  it("مابيلمسش حاجة تحت السقف", () => {
    const buckets = new Map([["a", state(1000)]]);
    expect(capBuckets(buckets, 0, 10)).toBe(0);
    expect(buckets.size).toBe(1);
  });

  it("بيشيل النوافذ اللي عدّت الأول", () => {
    const buckets = new Map<string, BucketState>([
      ["old", state(500)],
      ["live", state(5000)],
    ]);
    expect(capBuckets(buckets, 1000, 1)).toBe(1);
    expect(buckets.has("old")).toBe(false);
    expect(buckets.has("live")).toBe(true);
  });

  it("لو كله لسه حيّ، بيشيل الأقدم بالوقت", () => {
    const buckets = new Map<string, BucketState>([
      ["late", state(9000)],
      ["soon", state(3000)],
      ["mid", state(6000)],
    ]);
    capBuckets(buckets, 0, 2);
    expect(buckets.size).toBe(2);
    expect(buckets.has("soon")).toBe(false);
  });

  it("السقف بيتحقق بعد مهاجم بيولّد مفاتيح فريدة", () => {
    const buckets = new Map<string, BucketState>();
    for (let i = 0; i < 10_000; i += 1) {
      const decision = take(undefined, { limit: 1, windowMs: 60_000 }, 1000);
      buckets.set(`token-${i}`, decision.state);
    }
    expect(buckets.size).toBe(10_000);
    capBuckets(buckets, 1000, 5000);
    expect(buckets.size).toBe(5000);
  });
});
