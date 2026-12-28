import { describe, expect, it } from "vitest";
import { duplicateAngleErrors, slotsFromMatrix } from "./slots";

const row = (channel: string, journey: string) => `بوست ${channel} | جسم | دليل | اطلبيها | ${channel} | ${journey} | شكل [قناة: ${channel}] [رحلة: ${journey}]`;

describe("slots", () => {
  it("takes channel and journey from the matrix", () => {
    const slots = slotsFromMatrix([row("إنستجرام", "واعي بالمشكلة")], [], 3);
    expect(slots[0]).toMatchObject({ channel: "إنستجرام", journey: "واعي بالمشكلة" });
  });

  it("widens with the matrix's own objections when the plan is short", () => {
    const slots = slotsFromMatrix([row("إنستجرام", "واعي بالمشكلة")], ["السعر", "الشحن"], 3);
    expect(slots).toHaveLength(3);
    expect(slots[1]!.objection).toBe("السعر");
  });

  it("never invents a channel the matrix did not plan", () => {
    const slots = slotsFromMatrix([row("تيك توك", "واعي بالحل")], ["السعر"], 5);
    expect(slots.every((slot) => slot.channel === "تيك توك")).toBe(true);
  });
});

describe("angle refs", () => {
  it("refuses two records on one slot", () => {
    const errors = duplicateAngleErrors([{ angle_ref: "a" }, { angle_ref: "a" }]);
    expect(errors[0]).toContain("duplicate_angle");
  });
  it("passes distinct slots", () => {
    expect(duplicateAngleErrors([{ angle_ref: "a" }, { angle_ref: "b" }])).toEqual([]);
  });
  it("says nothing when the stage has no slots", () => {
    expect(duplicateAngleErrors([{}, {}])).toEqual([]);
  });
});

describe("a row that names its fields without brackets", () => {
  it("is still read", () => {
    const bare = "قناة: تيك توك | رحلة: غير واعي | شوفي الفرق بنفسك";
    const slots = slotsFromMatrix([bare], [], 1);
    expect(slots[0]).toMatchObject({ channel: "تيك توك", journey: "غير واعي" });
  });
});
