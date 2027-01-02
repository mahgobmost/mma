import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { couponCodeSpellings } from "@/lib/coupons/code";

// العيب اللي الاختبار ده بيمنعه — وأخطر واحد في الكوبونات:
//
// المطابقة كانت `ilike` مع فلت `%` و`_`. بس PostgREST بيقرا `*` كـ`%` كمان، و`*` مكانش في قايمة الفلت.
// يعني `coupon:"*"` كان بيطابق **أي كوبون على المتجر** وياخد خصمه، في التلات مسارات.
//
// الدرس: قايمة فلت أطول مش إصلاح. طول ما في نمط بيوصل للقاعدة، في wildcard ممكن يدخل. المطابقة بقت
// مساواة بالحرف على الشكلين اللي ممكن يتخزنوا بيهم — والاختبار بيفشل لو رجع أي `ilike("code"` تاني.
const ROUTES = [
  "app/api/store/order/route.ts",
  "app/api/store/cart-order/route.ts",
  "app/api/landing/order/route.ts",
];

describe("مطابقة كود الكوبون مساواة بالحرف، مش نمط", () => {
  for (const route of ROUTES) {
    it(`${route}: مفيش ilike على الكود`, () => {
      const source = readFileSync(join(process.cwd(), route), "utf8");
      expect(source, `${route}: رجع يستخدم ilike على الكود — أي نمط بيوصل للقاعدة بيسمح بـwildcard`).not.toMatch(/\.ilike\("code"/);
    });

    it(`${route}: الكود بيتطابق بالمساواة على الشكلين`, () => {
      const source = readFileSync(join(process.cwd(), route), "utf8");
      expect(source, `${route}: مفيش مطابقة كود أصلاً`).toContain("couponCodeSpellings(");
      expect(source, `${route}: المطابقة مش مساواة (.in على العمود)`).toMatch(/\.in\("code",\s*couponCodeSpellings\(/);
    });
  }

  it("النجمة مش نمط: بترجع شكل واحد حرفي ومش بتطابق أي كود حقيقي", () => {
    // الكود المخزّن مسموح فيه `[A-Z0-9_-]` بس (`couponCode`)، فالنجمة الحرفية مستحيل تكون كود —
    // يعني المساواة عليها بترجع صفر صفوف، مش أي كوبون.
    expect(couponCodeSpellings("*")).toEqual(["*"]);
    expect(couponCodeSpellings("%")).toEqual(["%"]);
    expect(couponCodeSpellings("_")).toEqual(["_"]);
  });

  it("الحالة مابتفرقش: الشكلين بيتطابقوا", () => {
    expect(couponCodeSpellings("summer")).toEqual(["SUMMER", "summer"]);
    expect(couponCodeSpellings(" SAVE_10 ")).toEqual(["SAVE_10", "save_10"]);
  });

  it("كود فاضي = مفيش مطابقة", () => {
    expect(couponCodeSpellings("   ")).toEqual([]);
  });
});
