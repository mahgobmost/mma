// الحارس: الحساب المفروض عليه مصادقة ثانية ولسه مامفعّلهاش بيقفل البيانات، وعنده باب التفعيل.
//
// العيب: `gateFor` ماكانش بينظر لـ`required` أصلًا — حساب المنصة المفروض عليه MFA ولسه ماسجّلش كان
// بيعدّي على كل حاجة، يعني الإلزام ماكانش موجود. والحل مش «اقفله خالص» (بيقفل صاحبه برّه بلا باب)،
// ولا «سيبه يعدّي» (ده اللي كان).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EMPTY_STATE, gateFor, nextScreen } from "./policy";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const base = { enrolled: false, pending: false, required: false, verified: false, lockedUntil: null, codesLeft: 0, failedCount: 0 };

describe("حساب `required` لسه مامفعّلش", () => {
  it("البوابة بترفض البيانات برمز مفهوم", () => {
    const gate = gateFor({ ...base, required: true }, { enforce: true });
    expect(gate.allowed).toBe(false);
    expect(gate.code).toBe("mfa_setup_required");
    expect(gate.status).toBe(403);
    expect(gate.message && gate.message.length).toBeGreaterThan(10);
  });

  it("والتفعيل نفسه مفتوح: مسارات MFA بتسأل `askerOf` مش `callerOf`", () => {
    for (const name of ["enroll", "confirm", "verify", "status", "backup-codes"]) {
      const route = read(`app/api/mfa/${name}/route.ts`);
      expect(route, `${name}: بيمرّ على البوابة`).toContain("askerOf(");
      expect(route, `${name}: بيتقفل بالبوابة`).not.toContain("callerOf(");
    }
    // وأي راوت بيانات بيمرّ على `callerOf`، و`callerOf` بتسأل البوابة.
    expect(read("lib/api/workspace-guard.ts")).toContain("gateForToken(");
  });

  it("بعد التفعيل بيفضل محتاج الرمز، ومش بيرجع يعدّي لوحده", () => {
    expect(gateFor({ ...base, required: true, enrolled: true, verified: false }).code).toBe("mfa_required");
    expect(gateFor({ ...base, required: true, enrolled: true, verified: true }).allowed).toBe(true);
    expect(nextScreen({ ...base, required: true })).toBe("setup");
  });

  it("حساب عادي (مش required) مالوش علاقة — مفيش تغيير في سلوكه", () => {
    expect(gateFor({ ...EMPTY_STATE }).allowed).toBe(true);
    expect(gateFor({ ...base, required: false }).allowed).toBe(true);
    // والإلزام بيتوقف من البيئة زي قبل كده.
    expect(gateFor({ ...base, required: true }, { enforce: false }).allowed).toBe(true);
  });
});
