// `/returns` عرض ٧ مرتجعات من مساحة تانية تحت اسم متجر مختلف: الراوت كان بيقرا جدول مقيّد بمساحة **بلا
// شرط مساحة**. ونفس العائلة اتلقت في `orders_page` قبلها. القاعدة اللي بتتكتب مرة وتتحرس:
//
//   أي راوت في `app/api` بيقرا جدول مقيّد بمساحة لازم (أ) يحل المساحة من دالة مشتركة ويتحقق من العضوية،
//   و(ب) يفلتر بيها **في الاستعلام نفسه**.
//
// الاستثناءات المكتوبة: راوتس المتجر العامة اللي مساحتها جاية من الـslug نفسه، مش من بارامتر بيوصل من
// برّه. والباقي متسجل في `workspace-scope-baseline.json` كسقّاطة بتقل ومش بتزيد.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const baseline = JSON.parse(readFileSync(join(root, "lib/api/workspace-scope-baseline.json"), "utf8")) as Record<string, number>;

const TABLES = ["store_returns", "landing_orders", "store_products", "landing_pages", "product_costs", "carts", "order_contacts", "store_reviews", "store_variants", "stock_movements", "landing_order_items", "store_customers", "purchase_orders", "coupons"];
const SCOPED = /\.eq\("workspace_id"/;
const GUARD = /callerOf|resolveReportWorkspace|resolveWorkspace|projectInMyShop|workspace-guard|activeWorkspaceId/;
const PUBLIC = new Set([
  "app/api/store/order/route.ts",
  "app/api/store/cart-order/route.ts",
  "app/api/store/cart/route.ts",
  "app/api/store/review/route.ts",
  "app/api/store/track/route.ts",
  "app/api/store/page-content/route.ts",
  // رسالة «كلّمنا»: المساحة بتتحدد من الـslug (`landing_pages.body->>slug`) والقراية مفلترة بيها،
  // والكتابة بتمر بدالة القاعدة. الرد مابيكشفش ولا صف ولا بيانات متجر — كلمة نجاح أو سبب رفض.
  "app/api/store/contact/route.ts",
  // كتالوج السلة: مساحته جاية من الـslug نفسه (`readSlugPage`)، والقراية مفلترة بيها في الاستعلام،
  // والرد فيه حقول العرض بس (مفيش `cost` ولا كمية). حارسه: `lib/store/the-catalog-shows-what-the-shop-shows.test.ts`.
  "app/api/store/catalog/route.ts",
  "app/api/landing/order/route.ts",
  // مفتاح وضع الصيانة: مساحته جاية من الـslug نفسه، والرد مابيكشفش غير «المفتاح صح ولا لأ».
  "app/api/storefront/maintenance/preview/route.ts",
  // طابور الشغل: بيتنادى بالسر بتاع الـcron أو بمفتاح الخدمة، وبيشتغل على كل المساحات بالتصميم —
  // مساحته جاية من صف المهمة نفسه (اللي عضويته متحقق منها وقت ما اتسجلت)، مش من بارامتر في الطلب.
  "app/api/jobs/tick/route.ts",
  // فحص التنبيهات: نفس وضع `jobs/tick` — كرون بمفتاح الخدمة، بيعدّ على كل المساحات بالتصميم، ومساحته
  // مش جاية من الطلب. أرقامه مجمّعة (عدّادات)، ومابيرجّعش صفوف أوردرات ولا بيانات عميل.
  "app/api/jobs/alerts/route.ts",
  // فحص الحياة: بيقرا عمود `id` واحد من صف واحد ومابيرجّعش أي بيانات متجر — بيقول «القاعدة بترد»
  // أو «مش بترد» وبس. مفيش مساحة في الطلب أصلاً، ومفيش صف بيطلع في الرد.
  "app/api/health/route.ts",
]);

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith(".ts") && !name.includes(".test.")) out.push(path);
  }
  return out;
}

describe("كل قراية متجر بتخص متجر واحد", () => {
  it("مفيش راوت جديد بيقرا جدول مساحة بلا شرط مساحة وحارس عضوية", () => {
    const grown: string[] = [];
    for (const file of files(join(root, "app/api"))) {
      const key = file.slice(root.length + 1);
      if (PUBLIC.has(key)) continue;
      const text = readFileSync(file, "utf8");
      if (!TABLES.some((table) => text.includes(`from("${table}")`))) continue;
      const scoped = SCOPED.test(text) && GUARD.test(text);
      if (scoped) continue;
      if (!(key in baseline)) grown.push(key);
    }
    expect(grown).toEqual([]);
  });

  it("و`/returns` نفسه مبقاش في القايمة (اتصلح)", () => {
    expect(baseline["app/api/returns/route.ts"]).toBeUndefined();
    const route = readFileSync(join(root, "app/api/returns/route.ts"), "utf8");
    expect(route).toContain('.eq("workspace_id", workspaceId)');
    expect(route).toContain("resolveReportWorkspace(");
  });
});

// ونفس القاعدة على الكتابة: `update`/`delete`/`upsert` على جدول مقيّد بمساحة لازم تكون محدودة بمساحة أو
// بصف واحد بالـ`id`. `notifications` كان `update` على `status = pending` بس — بيعلّم إشعارات كل المساحات.
describe("الكتابة كمان", () => {
  it("مفيش كتابة جديدة على جدول مساحة بلا شرط مساحة أو صف واحد", () => {
    const writeBaseline = JSON.parse(readFileSync(join(root, "lib/api/workspace-write-baseline.json"), "utf8")) as Record<string, number>;
    const TABLES_W = [...TABLES, "notifications"];
    const grown: string[] = [];
    for (const file of files(join(root, "app/api"))) {
      const key = file.slice(root.length + 1);
      const lines = readFileSync(file, "utf8").split("\n");
      let bad = 0;
      lines.forEach((line, index) => {
        const match = new RegExp(`from\\("(${TABLES_W.join("|")})"\\)`).exec(line);
        if (!match) return;
        const window = lines.slice(index, index + 22).join("\n");
        if (!/\.(update|delete|upsert)\(/.test(window)) return;
        if (/\.eq\("workspace_id"/.test(window) || /\.eq\("id"/.test(window)) return;
        bad += 1;
      });
      if (bad > (writeBaseline[key] ?? 0)) grown.push(`${key}: ${writeBaseline[key] ?? 0} → ${bad}`);
    }
    expect(grown).toEqual([]);
  });

  it("والإشعارات مبقيتش في القايمة", () => {
    const writeBaseline = JSON.parse(readFileSync(join(root, "lib/api/workspace-write-baseline.json"), "utf8")) as Record<string, number>;
    expect(writeBaseline["app/notifications/page.tsx"]).toBeUndefined();
  });
});
