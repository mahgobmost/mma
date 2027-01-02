// البوابة بتقفل لما ماتعرفش، ومابتفتحش.
//
// تلات عيوب من مراجعة Muse، وكلهم نفس الأصل: قرار أمان بيقع على «مفيش مصادقة تانية» لما الحقيقة إن
// «مش عارف». الأول: دالة الحالة لو غابت من القاعدة، البوابة كانت بتفتح لكل حد. التاني: حساب لسه مافعلّاش
// المصادقة كان بياخد `true` في `sessionIsVerified`، فكلمة سر مسروقة تشيل الإعداد. التالت: توكن بلا
// `session_id` كان بيرجع 500 بدل جملة تقول للمستخدم يعمل إيه.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { gateFor, stateFrom, stateUnavailableGate } from "./policy";

const server = readFileSync("lib/mfa/server.ts", "utf8");
const verify = readFileSync("app/api/mfa/verify/route.ts", "utf8");
const disable = readFileSync("app/api/mfa/disable/route.ts", "utf8");

describe("المصادقة الثانية بتفشل مغلقًا", () => {
  it("حالة مش مقروءة = ممنوع، مش مسموح", () => {
    // الدالة اللي بترجّع قرار البوابة لما الحالة ماتتقريش.
    const gate = stateUnavailableGate();
    expect(gate.allowed).toBe(false);
    expect(gate.status).toBe(503);
  });

  it("وغياب دالة الحالة بيرجّع رفض — بالنص، مش بغياب الاستثناء", () => {
    // الشرط الإيجابي: فرع الخطأ في `readState` بيرجّع `null` (مش حالة)، ومفيش مسار بيرجّع حالة من خطأ.
    expect(server).toMatch(/if \(error\) \{[\s\S]*?return null;/);
    // ومفيش خطأ بيصنع حالة: `stateFrom(null)` مابقتش موجودة في مسار الخطأ خالص.
    expect(server).not.toContain("stateFrom(null)");
    // والحالة الغايبة مش «موثّقة» بأي قراية.
    expect(stateFrom(null).verified).toBe(false);
    expect(stateFrom(null).enrolled).toBe(false);
    // و`gateForToken` بيحوّل الغياب لقرار ممنوع، مش لسماح.
    expect(server).toMatch(/if \(!state\) return stateUnavailableGate\(\);/);
    expect(stateUnavailableGate().allowed).toBe(false);
  });

  it("`sessionIsVerified` مابيقبلش حساب مش مفعّل", () => {
    expect(server).not.toContain("!state.enrolled || state.verified");
    expect(server).toContain("return state.verified;");
    // والتعطيل بيقول «مفيش حاجة تتعطّل» بدل ما يطلب رمز من حساب مالوش رمز.
    expect(disable).toContain("if (!state.enrolled)");
    expect(disable).toContain("مفيش حاجة تتعطّل");
  });

  it("توكن بلا `session_id` بيرجّع جملة، مش 500", () => {
    expect(verify).toContain('refusal("session_unknown"');
    expect(verify).toContain("سجّل خروج وادخل تاني");
  });

  it("والحساب غير المفعّل لسه بيدخل (القفل ده للإعداد، مش للمصادقة الاختيارية)", () => {
    // القرار ده مقصود: `gateFor` بيفتح لحساب مش مفعّل مالم يكن مطلوبًا منه، عشان مايقفلش صاحبه برّه.
    expect(gateFor(stateFrom({}), { enforce: true }).allowed).toBe(true);
    expect(gateFor(stateFrom({ required: true }), { enforce: true }).code).toBe("mfa_setup_required");
  });
});
