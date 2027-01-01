// الحارس: شغل التشغيل مش «تعديل بعد الاعتماد».
//
// العطل المقيس: كل مرحلة ناجحة بيكتب فيها التشغيل حقول في البراند برين، والحارس بيشوفها «اتغيرت بعد
// الاعتماد» فيرجّع 409 plan_stale — والحلقة 200 → 409 → 200 → 409 والمراحل واقفة عند 2 من 20.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { brainMap, changedFields } from "./brain-fingerprint";

const route = readFileSync("app/api/runs/route.ts", "utf8");

describe("التشغيل مايعطّلش نفسه", () => {
  it("بصمة الخطة بتتجدّد بعد كل مرحلة", () => {
    expect(route).toContain("brain_map: brainMap(rows)");
    expect(route).toContain("restamp");
  });

  it("بعد التجديد مفيش حقل بيتقرا «اتغيّر»", () => {
    const before = brainMap([{ field: "audience.pains", value: "قبل" }]);
    const after = brainMap([
      { field: "audience.pains", value: "قبل" },
      { field: "market.demand", value: "التشغيل كتبه" },
    ]);
    // من غير تجديد: السطر الجديد بيتقرا تغيير.
    expect(changedFields(before, [{ field: "audience.pains", value: "قبل" }, { field: "market.demand", value: "التشغيل كتبه" }])).toContain("market.demand");
    // بعد التجديد: مفيش تغيير.
    expect(changedFields(after, [{ field: "audience.pains", value: "قبل" }, { field: "market.demand", value: "التشغيل كتبه" }])).toEqual([]);
  });

  it("تعديل المستخدم بعد التجديد لسه بيتلقط", () => {
    const stamped = brainMap([{ field: "audience.pains", value: "قبل" }]);
    expect(changedFields(stamped, [{ field: "audience.pains", value: "المستخدم عدّله" }])).toEqual(["audience.pains"]);
  });

  it("فشل التجديد بيتسجل، مابيسكتش", () => {
    expect(route).toMatch(/restamp\.error[\s\S]{0,120}console\.error/);
  });
});
