import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// فحص كلمة السر بيفتح جلسة عند Supabase وبيقفلها بعدها — و`/auth/v1/logout` من غير `scope` بيلغي كل
// جلسات الحساب، مش الجلسة اللي معاه. النتيجة: التفعيل كان بيطرد المستخدم من جلسته هو.
//
// اتقاس على الحي (٢ يناير ٢٠٢٧): توكنين لنفس الحساب · خروج `scope=local` بواحد → التاني 200 ·
// خروج بلا scope بواحد → التاني 403. التست ده بيثبّت النداء الصح، لأن الفرق سطر واحد وأثره جلسة مقتولة.
describe("تسجيل الخروج بعد فحص كلمة السر", () => {
  const source = readFileSync(join(process.cwd(), "lib/mfa/server.ts"), "utf8");

  it("بيستخدم scope=local", () => {
    expect(source).toContain("/auth/v1/logout?scope=local");
  });

  it("ومفيش نداء `fetch` للخروج بلا scope (الشرح في التعليقات مش نداء)", () => {
    const calls = [...source.matchAll(/fetch\(`\$\{SUPABASE_URL\}\/auth\/v1\/logout[^`]*`/g)].map((match) => match[0]);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter((call) => !call.includes("scope=local"))).toEqual([]);
  });
});
