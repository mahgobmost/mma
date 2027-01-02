import { describe, expect, it } from "vitest";
import { EMPTY_STATE, enforcementOn, gateFor, nextScreen, stateFrom, statusLine, type MfaState } from "./policy";

const state = (patch: Partial<MfaState> = {}): MfaState => ({ ...EMPTY_STATE, ...patch });

describe("stateFrom", () => {
  it("يقرا الرد كما هو", () => {
    expect(stateFrom({ enrolled: true, pending: false, required: true, verified: false, locked_until: null, codes_left: 8, failed_count: 0 })).toEqual({
      enrolled: true,
      pending: false,
      required: true,
      verified: false,
      lockedUntil: null,
      codesLeft: 8,
      failedCount: 0,
    });
  });

  it("رد غريب = مش مفعّل، مش مفعّل بالشك", () => {
    expect(stateFrom(null).enrolled).toBe(false);
    expect(stateFrom({ enrolled: "true" }).enrolled).toBe(false);
    expect(stateFrom({ codes_left: -3 }).codesLeft).toBe(0);
  });
});

describe("gateFor", () => {
  it("حساب مش مفعّل بيمرّ زي الأول", () => {
    expect(gateFor(state()).allowed).toBe(true);
  });

  it("حساب مفعّل وجلسته لسه = 403 باسمه", () => {
    const gate = gateFor(state({ enrolled: true, verified: false }));
    expect(gate.allowed).toBe(false);
    expect(gate.code).toBe("mfa_required");
    expect(gate.status).toBe(403);
    expect(gate.message).toContain("مصادقة ثانية");
  });

  it("حساب مفعّل وجلسته عدّت = يمرّ", () => {
    expect(gateFor(state({ enrolled: true, verified: true })).allowed).toBe(true);
  });

  it("القفل المؤقت بيسبق كل حاجة", () => {
    const until = new Date(Date.now() + 5 * 60_000).toISOString();
    const gate = gateFor(state({ enrolled: true, lockedUntil: until }));
    expect(gate.allowed).toBe(false);
    expect(gate.code).toBe("mfa_locked");
    expect(gate.status).toBe(429);
  });

  it("قفل انتهى وقته مايقفلش", () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    expect(gateFor(state({ enrolled: true, verified: true, lockedUntil: past })).allowed).toBe(true);
  });

  it("`MFA_ENFORCE_OWNER=off` بيوقف الإلزام من غير كود", () => {
    expect(enforcementOn({ MFA_ENFORCE_OWNER: "off" })).toBe(false);
    expect(enforcementOn({ MFA_ENFORCE_OWNER: "on" })).toBe(true);
    expect(enforcementOn({})).toBe(true);
  });
});

describe("nextScreen", () => {
  it("حساب منصة مش مفعّل → التفعيل", () => {
    expect(nextScreen(state({ required: true }))).toBe("setup");
  });

  it("حساب منصة مفعّل وجلسته لسه → شاشة الرمز", () => {
    expect(nextScreen(state({ required: true, enrolled: true }))).toBe("challenge");
  });

  it("تاجر مفعّل بنفسه → شاشة الرمز، وتاجر مش مفعّل → الداشبورد", () => {
    expect(nextScreen(state({ enrolled: true }))).toBe("challenge");
    expect(nextScreen(state())).toBe("dashboard");
  });

  it("الإلزام المقفول بيرجّع حساب المنصة زي التاجر", () => {
    expect(nextScreen(state({ required: true }), { enforce: false })).toBe("dashboard");
  });
});

describe("statusLine", () => {
  it("لكل حالة جملة، ومفيش حالة فاضية", () => {
    expect(statusLine(state())).toContain("مش مفعّلة");
    expect(statusLine(state({ required: true }))).toContain("إلزامية");
    expect(statusLine(state({ enrolled: true }))).toContain("محتاج رمز");
    expect(statusLine(state({ enrolled: true, verified: true }))).toContain("عدّت التحقق");
  });
});
