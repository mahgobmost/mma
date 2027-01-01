import { describe, expect, it } from "vitest";
import { DEFAULT_RETURN_DAYS, MAX_RETURN_DAYS, returnDaysFrom, returnWindow } from "./window";

const now = new Date("2027-01-01T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();

describe("returnDaysFrom", () => {
  it("reads the number the shop set", () => {
    expect(returnDaysFrom({ options: { returnDays: 30 } })).toBe(30);
    expect(returnDaysFrom({ options: { returnDays: "7" } })).toBe(7);
  });

  it("falls back to the default when nothing readable is set", () => {
    expect(returnDaysFrom(null)).toBe(DEFAULT_RETURN_DAYS);
    expect(returnDaysFrom({})).toBe(DEFAULT_RETURN_DAYS);
    expect(returnDaysFrom({ options: { returnDays: "abc" } })).toBe(DEFAULT_RETURN_DAYS);
  });

  it("keeps the number inside what a shop can mean", () => {
    expect(returnDaysFrom({ options: { returnDays: -5 } })).toBe(0);
    expect(returnDaysFrom({ options: { returnDays: 9000 } })).toBe(MAX_RETURN_DAYS);
  });
});

describe("returnWindow", () => {
  it("allows a return inside the window and says how long is left", () => {
    const out = returnWindow({ deliveredAt: daysAgo(5), now, days: 14 });
    expect(out.ok).toBe(true);
    if (out.ok) expect(out.daysLeft).toBe(9);
  });

  it("allows the last day of the window", () => {
    expect(returnWindow({ deliveredAt: daysAgo(14), now, days: 14 }).ok).toBe(true);
  });

  it("refuses one day past it, and names the two numbers", () => {
    const out = returnWindow({ deliveredAt: daysAgo(15), now, days: 14 });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.daysLate).toBe(1);
      expect(out.message).toContain("14");
      expect(out.message).toContain("15");
    }
  });

  it("does not invent lateness for an order that was never marked delivered", () => {
    expect(returnWindow({ deliveredAt: null, now, days: 14 }).ok).toBe(true);
  });

  it("treats zero days as «no returns», not as «late»", () => {
    const out = returnWindow({ deliveredAt: daysAgo(400), now, days: 0 });
    expect(out.ok).toBe(true);
  });
});
