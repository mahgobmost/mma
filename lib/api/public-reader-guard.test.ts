// The service key must never become a way around RLS.
//
// `publicReader()` reads with the service key, and the service key does exactly what the request says.
// So a route that takes a workspace from the request — a query string, a body field, a cookie — has to
// prove the caller belongs to that workspace first (`lib/api/workspace-guard`). The studio routes do.
// The storefront routes do not need to, because the workspace they read is the one a database row
// names, never one the caller named.
//
// This test fails the build when a file starts using `publicReader()` without the guard and without
// being listed below. Adding a file to the list is a decision with a written reason, and the list is
// checked for stale entries, so it cannot quietly grow into a habit.

import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();

/** Files that may use `publicReader()` without the workspace guard, and why. */
const PUBLIC_BY_DESIGN: Record<string, string> = {
  // معاينة منتج لزائر: بتقرا الصفحة المنشورة بمفتاح الخدمة زي صفحة المنتج نفسها، والحرّاس `hasStoreSlug`.
  "app/s/[slug]/p/[id]/preview/page.tsx": "معاينة منتج: قراية عامة للصفحة المنشورة، زي صفحة المنتج.",
  "lib/landing/public-reader.ts": "the service-key client itself",
  "lib/store/page.ts": "helper for the public storefront; the workspace comes from the page row it read",
  "app/api/health/sitemap/route.ts": "health check: counts pages, returns no caller data",
  // It asks whether a column exists (a one-row select per column, no row returned to anyone) so a deploy
  // that carries a write the database cannot take fails loudly instead of taking orders down. It reads no
  // tenant row, and it is behind the cron secret: a browser gets `{ ok }` and nothing else.
  "app/api/health/schema/route.ts": "schema probe: asks whether a column exists, behind the cron secret",
  // فحص الحياة: بيقرا صف واحد (`id` بس) عشان يعرف القاعدة بترد ولا لأ، ومابيرجّعش أي صف ولا أي بيانات
  // متجر — الرد فيه الـcommit وحالة القاعدة كلمة واحدة. مفيش مساحة في الطلب، فمفيش مساحة تتحقق.
  "app/api/health/route.ts": "liveness probe: one id row to see the database answers, no tenant row returned",
  "app/api/landing/order/route.ts": "public storefront order: workspace comes from the landing page row",
  "app/api/store/order/route.ts": "public storefront order: slug -> landing page row -> workspace",
  "app/api/store/cart-order/route.ts": "public storefront cart order: same rule as the order route",
  "app/api/store/cart/route.ts": "public storefront cart: same rule",
  "app/api/store/review/route.ts": "public storefront review: same rule",
  // رسالة الزائر للتاجر: المساحة من الـslug (صف صفحة منشورة)، والكتابة بتمر بدالة القاعدة اللي بتفحص
  // المتجر والحد المعدل. الراوت مايقراش صف متجر ولا بيرجّعه — بس بيدور على مساحة الـslug.
  "app/api/store/contact/route.ts": "public contact message: slug -> published page row -> workspace",
  "app/api/store/track/route.ts": "public order tracking: slug -> landing page row -> workspace",
  // بواب كلمة سر المتجر: الزائر مجهول بطبيعته، والمساحة بتيجي من صف الصفحة اللي الـslug بيسميه. القراية
  // بخدمة الـreader (عشان RLS على كلاينت أنون كانت بترد «المتجر مش موجود» لمتجر واقف)، والكتابة بتحصل
  // بكلاينت صاحب الجلسة نفسه (`callerClient`) فالصلاحية هي اللي بتحكم، مش المفتاح.
  "app/api/storefront/password/route.ts": "store password gate: slug -> page row -> workspace, visitor is anonymous by definition; writes go through the caller's own client",
  "app/api/store/catalog/route.ts": "public cart catalogue: slug -> page row -> workspace, display columns only, 60/min",
  "app/api/storefront/maintenance/preview/route.ts": "maintenance key link: slug -> page row -> cookie, no tenant data returned",
  "app/l/[id]/route.ts": "public landing page by id or slug; serves published HTML only",
  "lib/landing/sitemap-entries.ts": "public sitemap: published pages only",
  "app/s/metadata.ts": "store page metadata; the slug decides the store",
  "app/s/pixels.ts": "store pixel config; the slug decides the store",
  "app/s/collections.ts": "store collections; the slug decides the store",
  "app/s/[slug]/page.tsx": "store page; the slug decides the store",
  "app/s/[slug]/cart/page.tsx": "store cart page; the slug decides the store",
  "app/s/[slug]/checkout/page.tsx": "store checkout page; the slug decides the store",
  "app/s/[slug]/collection/[name]/page.tsx": "store collection page; the slug decides the store",
  "app/s/[slug]/products/page.tsx": "store catalogue page; the slug decides the store",
  "app/s/[slug]/orders/page.tsx": "store order lookup; the slug decides the store",
  "app/s/[slug]/p/[id]/page.tsx": "store product page; the slug decides the store",
  "app/s/[slug]/pages/[key]/page.tsx": "store content page; the slug decides the store",
  "app/s/[slug]/search/page.tsx": "store search page; the slug decides the store",
  "app/s/[slug]/thanks/[id]/page.tsx": "store thank-you page; the slug decides the store",
};

/** Files that may read the service key straight from the environment. */
const SERVICE_KEY_READERS = new Set<string>([
  "lib/landing/public-reader.ts",
  "lib/exports/store.ts",
  // سجل التشغيل: `runs` · `run_stages` · `stage_outputs`. الصلاحية بتتأكد عند الباب بجلسة المستخدم
  // (المشروع والخطة والبراند برين)، والمساحة بتيجي من صف المشروع اللي اتقرا هناك — مش من الريكوست.
  // بعد كده الكتابة سجل تنفيذ السيرفر، وRLS كانت بترميها في السكوت فالتشغيل يموت عند أول وكيل.
  "lib/runs/bookkeeping.ts",
  // المصادقة الثانية: المفتاح هنا مش عميل قاعدة ومش بيقرا ولا بيكتب صف. السر اللي بيتقرا هو
  // **مادة اشتقاق** لمفتاح تشفير سر TOTP (HKDF → AES-256-GCM)، عشان الميزة تشتغل من غير سر جديد
  // يتظبط على الـWorker. مفيش أي طلب مستخدم بيوصل بيه للقاعدة، و`MFA_ENC_KEY` لو اتظبط بياخد الأولوية.
  "lib/mfa/crypto.ts",
  // نداءات المصادقة الثانية بعد `0418`: الدوال بقت `service_role` بس، والراوت هو اللي يتحقق من الجلسة
  // (`askerOf`) ومن كلمة السر أو العامل الثاني قبل أي نداء. المفتاح مايتعرضش للمتصفح، والملف ده مش
  // بيقرا صف ولا بيكتب صف من غير الراوت — بيستدعي دوال `security definer` بصلاحية الخادم.
  "lib/mfa/server.ts",
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, out);
      continue;
    }
    if (!/\.(ts|tsx)$/.test(entry)) continue;
    if (/\.test\.(ts|tsx)$/.test(entry)) continue;
    out.push(full);
  }
  return out;
}

/**
 * Source with comments removed, so a sentence about `publicReader()` is not a use of it.
 *
 * The test matched a comment once: `lib/orders/throttle.ts` explains in prose why it does *not* call
 * `publicReader()`, and the explanation failed the build. A comment is not a call site, and a test that
 * reads comments as code teaches people to stop writing the explanation.
 */
function codeOnly(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, "") // block and JSDoc comments
    .split("\n")
    .map((line) => {
      const t = line.trimStart();
      // A line that starts with `//` is a comment. Anything else keeps its `//` so a URL in a
      // string literal cannot swallow a real call that follows it on the same line.
      return t.startsWith("//") ? "" : line;
    })
    .join("\n");
}

function sources(): { rel: string; text: string }[] {
  return ["app", "lib"]
    .map((dir) => join(ROOT, dir))
    .flatMap((dir) => {
      try {
        return walk(dir);
      } catch {
        return [];
      }
    })
    .map((full) => ({
      rel: full.slice(ROOT.length + 1).split("\\").join("/"),
      text: codeOnly(readFileSync(full, "utf8")),
    }));
}

const USES_PUBLIC_READER = /\bpublicReader\s*\(/;
const IMPORTS_GUARD = /from\s+["'][^"']*workspace-guard["']/;
const CALLS_OWNS_WORKSPACE = /\bownsWorkspace\s*\(/;

describe("the service key stays behind the workspace guard", () => {
  const files = sources();

  it("finds the app and the library at all", () => {
    // A walk that finds nothing would pass every check below for the wrong reason.
    expect(files.length).toBeGreaterThan(50);
  });

  it("every file using publicReader() either checks ownership or is listed as public", () => {
    const offenders = files
      .filter((file) => USES_PUBLIC_READER.test(file.text))
      .filter((file) => !IMPORTS_GUARD.test(file.text))
      .filter((file) => !(file.rel in PUBLIC_BY_DESIGN))
      .map((file) => file.rel);
    expect(offenders).toEqual([]);
  });

  it("a file that imports the guard actually calls it", () => {
    // الملفات المعلنة «عامة بطبيعتها» مستثناة: بتستورد حارس المساحة لأدوات تانية (`callerOf`,
    // `canEditWorkspace`) مش لـ`ownsWorkspace` — الزائر فيها مجهول بطبيعته، والمساحة بتيجي من الصف.
    const imported = files.filter(
      (file) => IMPORTS_GUARD.test(file.text) && USES_PUBLIC_READER.test(file.text) && !(file.rel in PUBLIC_BY_DESIGN),
    );
    expect(imported.length).toBeGreaterThan(0);
    const notCalled = imported.filter((file) => !CALLS_OWNS_WORKSPACE.test(file.text)).map((file) => file.rel);
    expect(notCalled).toEqual([]);
  });

  it("the public list has no stale entries", () => {
    const byPath = new Map(files.map((file) => [file.rel, file.text]));
    const stale = Object.keys(PUBLIC_BY_DESIGN).filter((rel) => {
      const text = byPath.get(rel);
      return !text || !USES_PUBLIC_READER.test(text);
    });
    expect(stale).toEqual([]);
  });

  it("the public list carries a reason for every entry", () => {
    const empty = Object.entries(PUBLIC_BY_DESIGN)
      .filter(([, reason]) => !reason.trim())
      .map(([rel]) => rel);
    expect(empty).toEqual([]);
  });

  it("only the named files read the service key from the environment", () => {
    const readers = files
      .filter((file) => /SUPABASE_SERVICE_KEY\s*\?\?/.test(file.text))
      .map((file) => file.rel)
      .filter((rel) => !SERVICE_KEY_READERS.has(rel));
    expect(readers).toEqual([]);
  });
});
