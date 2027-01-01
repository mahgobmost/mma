// الحارس: عدّاد التتبّع بيعدّ كل محاولة، والحد ٢٠ في الساعة.
//
// اتقاس على الحي: ٢١ نداء متتالي على `track_order` كلهم 200 وصفر 429. السبب في الكود: المحاولة كانت
// بتتسجل **بس لما تترفض** — فالعدّاد ماكانش بيكبر أبدًا، والحد كان رقم في ملف.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TRACK_LIMIT_PER_HOUR, trackVerdict } from "@/lib/orders/track-limit";

const route = readFileSync(join(process.cwd(), "app/api/store/track/route.ts"), "utf8");

describe("حد التتبّع", () => {
  it("٢٠ في الساعة", () => {
    expect(TRACK_LIMIT_PER_HOUR).toBe(20);
  });

  it("الرفض بعد الحد، والرسالة عربية", () => {
    expect(trackVerdict({ count: 19, counted: true }).allowed).toBe(true);
    const blocked = trackVerdict({ count: 20, counted: true });
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) {
      expect(blocked.code).toBe("too_many_lookups");
      expect(blocked.message).toMatch(/[\u0600-\u06FF]/);
    }
  });

  it("العدّاد بيتكتب لكل محاولة، مش على الرفض بس", () => {
    const insert = route.indexOf('.from("order_limit_events")\n      .insert(');
    const refuse = route.indexOf("if (!verdict.allowed) return fail(429");
    expect(insert).toBeGreaterThan(-1);
    expect(refuse).toBeGreaterThan(insert);
  });

  it("قراية العدّاد فشلت = مابنقفلش الباب في وش العميل", () => {
    expect(trackVerdict({ count: null, counted: false }).allowed).toBe(true);
  });
});
