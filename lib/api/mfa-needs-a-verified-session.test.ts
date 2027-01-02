// الحارس: تعطيل المصادقة الثانية وتوليد رموز احتياطية محتاجين جلسة عدّت التحقق، مش كلمة سر بس.
//
// العيب المقيس: `disable` و`backup-codes` كانوا بيكتفوا بكلمة السر — يعني كلمة مسروقة بتشيل إعداد
// الأمان نفسه من غير ما تعدّيه. والبوابة كانت fail-open: أي خطأ في قراية الحالة = «مفيش مصادقة
// تانية = مسموح»، وعدّاد المحاولات كان بيسمح لما يقع.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const server = read("lib/mfa/server.ts");

describe("المصادقة الثانية: القرارات بتقف على الجانب الآمن", () => {
  it("التعطيل والرموز الاحتياطية بيفحصوا الجلسة مش كلمة السر بس", () => {
    for (const path of ["app/api/mfa/disable/route.ts", "app/api/mfa/backup-codes/route.ts"]) {
      const route = read(path);
      expect(route, `${path}: مفيش فحص جلسة موثّقة`).toContain("sessionIsVerified(");
      expect(route, `${path}: الفحص مش قبل العملية`).toMatch(/sessionIsVerified\([\s\S]*?rpc\(/);
    }
  });

  it("حالة مش مقروءة = رفض، والدالة الغايبة مش استثناء", () => {
    // **القرار اتغيّر بأمر المراجعة:** «الدالة الغايبة = سماح» كان fail-open — أي خطأ في القاعدة كان
    // بيبقى بوابة مفتوحة. الغياب بقى `null` زي أي خطأ، والبوابة بتحوّله 503 بجملة تقول السبب.
    expect(server).toContain("PGRST202");
    // الشرط الإيجابي: الغياب بيرجّع `null` من فرع الخطأ — يعني رفض، مش «مفيش استثناء» وخلاص.
    expect(server).toMatch(/if \(error\) \{[\s\S]*?return null;/);
    // ومفيش خطأ بيصنع حالة: `stateFrom(null)` مابقتش موجودة في مسار الخطأ خالص.
    expect(server).not.toContain("stateFrom(null)");
    // وأي خطأ تاني بيرجع null، والبوابة بتحوّله رفض 503 بدل ما تعدّي.
    expect(server).toContain("if (!state) return stateUnavailableGate();");
    const policy = read("lib/mfa/policy.ts");
    expect(policy).toContain("export function stateUnavailableGate()");
    expect(policy).toMatch(/stateUnavailableGate[\s\S]*?allowed: false[\s\S]*?status: 503/);
  });

  it("عدّاد المحاولات لما يقع بيقفل الباب مش بيفتحه", () => {
    const bucket = server.slice(server.indexOf("export async function takeBucket"));
    expect(bucket).not.toContain("allowed: true, retryAfterSec: 0");
    expect((bucket.match(/allowed: false, retryAfterSec: 30/g) ?? []).length).toBe(2);
  });

  it("كل راوت بيقرا الحالة بيتعامل مع «مش مقروءة»", () => {
    for (const path of ["enroll", "status", "confirm", "verify", "backup-codes"]) {
      const route = read(`app/api/mfa/${path}/route.ts`);
      expect(route, `${path}: بيعدّي على حالة null`).toContain("mfa_state_unavailable");
    }
  });
});
