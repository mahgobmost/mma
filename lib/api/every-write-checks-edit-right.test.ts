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
  // حسابات المستخدم نفسه: التحقق بخطوتين بيتظبط على الشخص، مش على متجر.
  "app/api/mfa/",
  // سلة الزائر وتقييمه وتتبعه: مفيش جلسة، والتحقق من رقم الأوردر/المتجر نفسه.
  "app/api/store/cart/",
  "app/api/store/review/",
  "app/api/store/track/",
  // `landing/route` بيرسم HTML ويرجّعه، مابيكتبش صف ولا بيعدّل متجر (مفيش `.from(` في الملف).
  "app/api/landing/route.ts",
  // تعليم الإشعار مقروء: الصف في `notification_reads` مفتاحه `(notification_id, user_id)` — حالة
  // قراءة شخصية، مش تعديل على بيانات متجر.
  "app/api/notifications/",
  // راوتس بترسم/بتحسب وترجّع، مابتكتبش صف ولا بتعدّل متجر (مفيش `.from(` كتابة فيهم).
  "app/api/social/",
  "app/api/competitors/",
  "app/api/report/",
  "app/api/analyze/",
  "app/api/search/probe/",
  "app/api/model/probe/",
  // مهام داخلية بتاعة النظام: بتحرسها `CRON_SECRET` (`lib/gateway/cron-auth.ts`)، مش عضوية مساحة.
  "app/api/jobs/",
  "app/api/schedules/",
  "app/api/webhooks/dispatch/",
  // سجل الأخطاء: بيتكتب من أي عضو في المساحة (خطأ بيحصل في شاشته)، والسياسة `error_events_insert`
  // في القاعدة بتمنع غير العضو. مفيش «صلاحية تعديل» تتطلبها الكتابة دي — مش كتابة على بيانات متجر.
  "app/api/errors/",
  // رسالة «كلّمنا» من زائر المتجر: مفيش جلسة أصلًا، والكتابة بتمر بدالة القاعدة (`store_message_send`)
  // اللي بتحدد المساحة من الـslug وبتمنع قراية الرسايل وإدخالها المباشر. مفيش «صلاحية تعديل» تتطلبها.
  "app/api/store/contact/",
  // طابور الشغل: بيتنادى بالهيدر الداخلي (`x-mma-internal`) أو بحساب الخدمة، وبيشتغل على كل المساحات
  // بالتصميم. مساحته جاية من صف المهمة نفسه، مش من بارامتر في الطلب — زي `jobs/tick` بالظبط.
  "app/api/jobs/",
];

const WRITE = /export\s+async\s+function\s+(POST|PUT|PATCH|DELETE)\b/;
/** أي دليل على فحص حق التعديل: دالة الحارس، أو الدور نفسه، أو دالة قاعدة بتفحص `is_workspace_editor`. */
const EDIT_CHECK = /editorOf\(|requireEditor\(|forbiddenEdit\(|canEditWorkspace\(|editorWorkspaceIds|role\s*===\s*["'](editor|owner)["']|is_workspace_editor/;
/**
 * `resolveWorkspace` لوحدها بتثبت إنه قرا العضوية، مش إنه فحص الدور — فبتتحسب دليل بس لو معاها
 * `EDIT_ROLES` أو `403 workspace_read_only` **في نفس الملف**.
 */
const RESOLVE_WITH_ROLE = /resolveWorkspace\(/;
const ROLE_PROOF = /EDIT_ROLES|workspace_read_only|resolved\.(ok|status)/;

/**
 * راوتس اللي فحص التعديل بتاعها **جوه دالة في القاعدة** — والكومنت مش دليل، التعريف هو الدليل.
 * الاختبار بيقرا الميجريشن اللي بتعرّف الدالة ويتأكد إنها بتفحص `is_workspace_editor`، ولو الدالة مش
 * موجودة في أي ميجريشن = أحمر (زي دالة كانت بتتنادي ومكانتش موجودة لا في القاعدة ولا في الريبو).
 */
const VIA_FUNCTION: Record<string, string> = {
  "app/api/inventory/adjust/route.ts": "stock_adjust",
};

/**
 * راوتس اللي فحص التعديل بتاعها في **هيلبر مشترك** بيتنادى بوضع الكتابة. الدليل: الراوت بينادي الهيلبر
 * بـ`true` (وضع الكتابة)، والهيلبر نفسه بيفحص `canEditWorkspace`.
 */
const DELEGATED: Record<string, { helper: string; call: RegExp; proof: RegExp }> = {
  "app/api/webhooks/route.ts": { helper: "lib/webhooks/route-helpers.ts", call: /pickWorkspace\([\s\S]{0,200}?,\s*true\s*\)/, proof: /canEditWorkspace\(/ },
  "app/api/webhooks/[id]/route.ts": { helper: "lib/webhooks/route-helpers.ts", call: /pickWorkspace\([\s\S]{0,200}?,\s*true\s*\)/, proof: /canEditWorkspace\(/ },
  "app/api/webhooks/[id]/test/route.ts": { helper: "lib/webhooks/route-helpers.ts", call: /pickWorkspace\([\s\S]{0,200}?,\s*true\s*\)/, proof: /canEditWorkspace\(/ },
};

function delegatedChecksEditor(path: string): boolean {
  const rule = DELEGATED[path];
  if (!rule) return false;
  const route = readFileSync(join(root, path), "utf8");
  const helper = readFileSync(join(root, rule.helper), "utf8");
  return rule.call.test(route) && rule.proof.test(helper);
}

function functionChecksEditor(name: string): boolean {
  const dir = join(root, "supabase/migrations");
  const definition = new RegExp(`function\\s+(public\\.)?${name}\\s*\\(`, "i");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql"))) {
    const source = readFileSync(join(dir, file), "utf8");
    const at = source.search(definition);
    if (at === -1) continue;
    if (/is_workspace_editor/.test(source.slice(at, at + 4000))) return true;
  }
  return false;
}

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
      if (!WRITE.test(source)) return false;
      const viaFunction = VIA_FUNCTION[path];
      if (viaFunction) return !functionChecksEditor(viaFunction);
      if (DELEGATED[path]) return !delegatedChecksEditor(path);
      if (EDIT_CHECK.test(source)) return false;
      // الاتنين في نفس الملف: الحل + إثبات فحص الدور.
      return !(RESOLVE_WITH_ROLE.test(source) && ROLE_PROOF.test(source));
    });
}

describe("كل راوت كتابة بيفحص حق التعديل", () => {
  it("مفيش راوت جديد بيكتب على مساحة بفحص عضوية بس", () => {
    const open = offenders().filter((path) => !baseline.includes(path));
    expect(open).toEqual([]);
  });

  it("والدالة اللي في القاعدة بتتفحص من تعريفها، مش من كومنت", () => {
    // `stock_adjust` بتحرس التعديل جوه القاعدة — والدليل تعريفها في الميجريشن.
    expect(functionChecksEditor("stock_adjust")).toBe(true);
    // دالة مش موجودة = أحمر، مش «افتراض إنها بتفحص».
    expect(functionChecksEditor("no_such_function_xyz")).toBe(false);
  });

  it("والهيلبر المشترك بيتأكد بنفسه، مش بالكومنت", () => {
    // `pickWorkspace` بوضع الكتابة بيفحص `canEditWorkspace` — والدليل في الملف نفسه.
    expect(delegatedChecksEditor("app/api/webhooks/route.ts")).toBe(true);
    // راوت مش في الجدول = مفيش دليل.
    expect(delegatedChecksEditor("app/api/agents/route.ts")).toBe(false);
  });

  it("والـbaseline بيسقط بس: مفيش سطر لدين اتصلح خلاص", () => {
    const open = offenders();
    const stale = baseline.filter((path) => !open.includes(path));
    expect(stale).toEqual([]);
  });
});
