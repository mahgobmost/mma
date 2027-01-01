// العميل اللي بيقرا «مش بنوصّل» بيفتكر إن المتجر مش بيوصل بلده، والتاجر بيفتكر إنه قفل محافظة.
// الحقيقة في الحالتين اللي التاجر ما لمسش حاجة: المتجر لسه ما اتحطّش فيه سعر شحن. الرسالتين مختلفتين
// لأن الحالتين مختلفتين.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { rateRefusal } from "./no-rate-is-two-different-things";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("رفض الشحن بيقول السبب الحقيقي", () => {
  it("جدول أسعار فاضي: «لسه محددش سعر شحن»", () => {
    for (const empty of [{}, null, undefined]) {
      const refusal = rateRefusal("الجيزة", empty as Record<string, number> | null);
      expect(refusal.code).toBe("shop_not_priced");
      expect(refusal.message).toContain("لسه محددش سعر شحن");
      expect(refusal.message).toContain("الجيزة");
    }
  });

  it("جدول فيه أسعار والمحافظة مش فيه: «مش بنوصّل»", () => {
    const refusal = rateRefusal("الجيزة", { القاهرة: 50, الإسكندرية: 65 });
    expect(refusal.code).toBe("no_rate");
    expect(refusal.message).toContain("مش بنوصّل لمحافظة الجيزة");
  });

  it("تاجر قفل كل المحافظات (قيم null): ده قرار، مش إعداد ناقص", () => {
    const refusal = rateRefusal("الجيزة", { القاهرة: null, الإسكندرية: null });
    expect(refusal.code).toBe("no_rate");
  });

  it("والمسارين بيستعملوا نفس القرار", () => {
    for (const route of ["app/api/store/order/route.ts", "app/api/landing/order/route.ts"]) {
      const source = read(route);
      expect(source, route).toContain("rateRefusal(governorate");
      // الرسالة القديمة الموحّدة مابقتش تتكتب في المسار نفسه.
      expect(source, route).not.toContain("مش بنوصّل لـ${governorate} دلوقتي");
      // «لـ» ملزوقة في اسم عربي بتطلع «لـأتلانتس» على الشاشة.
      expect(source, route).not.toContain("لـ${");
    }
  });

  it("ومفيش نص إنجليزي في الرسالتين", () => {
    for (const refusal of [rateRefusal("الجيزة", {}), rateRefusal("الجيزة", { القاهرة: 50 })]) {
      expect(/[a-z]{3,}/i.test(refusal.message), refusal.message).toBe(false);
    }
  });
});
