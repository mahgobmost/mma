// راوت كتابة بيفحص العضوية بس = شريك في المساحة بيغيّر متجر مش بتاعه.
//
// الحارس بيلف على `app/api` ويكتشف راوتس الكتابة بنفسه (`POST`/`PUT`/`PATCH`/`DELETE`)، مش من قايمة
// مكتوبة بالإيد: أي راوت جديد بيتفحص من أول يوم، ومحدش لازم يفتكر يضيفه.
//
// والـbaseline ملف منفصل بيسقط بس: اللي اتصلح لازم يخرج منه (سطر باقي في القايمة = أحمر)، فأي دين قديم
// بيقصر، وأي راوت جديد بلا فحص = أحمر من أول كوميت.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const baseline = JSON.parse(readFileSync(join(root, "lib/api/write-guard-baseline.json"), "utf8")) as string[];

/** الكتابة على مساحة عمل محتاجة صلاحية تعديل. الحاجات دي مش كتابة على مساحة: */
const NOT_A_WORKSPACE_WRITE = [
  "app/api/auth/", // تسجيل دخول وخروج وحساب المستخدم نفسه
  "app/api/build/",
  "app/api/health/",
  "app/api/store/order/", // أوردر الزائر: مفيش جلسة أصلًا
  "app/api/store/cart-order/",
  "app/api/landing/order/",
  "app/api/track/", // الزائر بيكتب باسم رقم أوردره
  "app/api/reviews/",
  "app/api/coupons/validate/",
  "app/api/shipping/quote/",
  "app/api/csp-report/",
];

const WRITE = /export\s+async\s+function\s+(POST|PUT|PATCH|DELETE)\b/;
/** أي دليل على فحص حق التعديل: دالة الحارس، أو الدور نفسه، أو دالة قاعدة بتفحص `is_workspace_editor`. */
const EDIT_CHECK = /editorOf\(|forbiddenEdit\(|canEditWorkspace\(|editorWorkspaceIds|role\s*===\s*["'](editor|owner)["']|is_workspace_editor|requireEditor/;

function routes(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...routes(full));
    else if (name === "route.ts" || name === "route.tsx") out.push(full.replace(root + "/", ""));
  }
  return out;
}

function offenders(): string[] {
  return routes(join(root, "app/api"))
    .filter((path) => !NOT_A_WORKSPACE_WRITE.some((prefix) => path.startsWith(prefix)))
    .filter((path) => {
      const source = readFileSync(join(root, path), "utf8");
      return WRITE.test(source) && !EDIT_CHECK.test(source);
    });
}

describe("كل راوت كتابة بيفحص حق التعديل", () => {
  it("مفيش راوت جديد بيكتب على مساحة بفحص عضوية بس", () => {
    const open = offenders().filter((path) => !baseline.includes(path));
    expect(open).toEqual([]);
  });

  it("والـbaseline بيسقط بس: مفيش سطر لدين اتصلح خلاص", () => {
    const open = offenders();
    const stale = baseline.filter((path) => !open.includes(path));
    expect(stale).toEqual([]);
  });
});
