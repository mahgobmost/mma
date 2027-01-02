// المُختار «qa.store.complete» وظهرت ٧ مرتجعات من مساحة تانية: السياسة بتسمح للأعضاء يقراوا، والـAPI كان
// بيقرا `store_returns` بلا أي شرط مساحة — فالعضو في متجرين بيشوف مرتجعات الاتنين في قايمة واحدة.
// القاعدة: المساحة بتتحل من دالة واحدة، والفلتر في الاستعلام نفسه، والشاشة بتبعت المتجر المفتوح.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/returns/route.ts"), "utf8");
const page = readFileSync(join(root, "app/returns/page.tsx"), "utf8");

describe("قايمة المرتجعات لمتجر واحد", () => {
  it("الراوت بيحل المساحة ويتحقق من العضوية", () => {
    expect(route).toContain("callerOf(request)");
    expect(route).toContain("resolveReportWorkspace(");
  });

  it("والفلتر في الاستعلام نفسه", () => {
    expect(route).toContain('.eq("workspace_id", workspaceId)');
    expect(route).toContain('from("landing_orders").select("id").eq("workspace_id", workspaceId)');
  });

  it("والشاشة بتبعت المتجر المفتوح", () => {
    expect(page).toContain('params.set("workspace", opened)');
  });
});

// نفس العائلة في نفس اليوم: كتالوج المرتجعات وبحث الأوردرات كانوا بيقروا `store_products` و
// `landing_orders` بلا شرط مساحة — بحث بموبايل واحد كان بيجيب أوردر متجر تاني.
describe("كتالوج المرتجعات وبحث الأوردرات", () => {
  it("الاتنين بيحلوا المساحة ويفلتروا بيها في الاستعلام", () => {
    for (const file of ["app/api/returns/catalog/route.ts", "app/api/returns/orders/route.ts"]) {
      const text = readFileSync(join(root, file), "utf8");
      expect(text).toContain("resolveReportWorkspace(");
      expect(text).toContain('.eq("workspace_id", workspaceId)');
    }
  });

  it("والشاشة بتبعت المتجر في النداءين", () => {
    expect(page).toContain("/api/returns/catalog${opened");
    expect(page).toContain("/api/returns/orders?q=${encodeURIComponent(typed)}${opened");
  });
});

// «علّم الكل كمقروء» كان بيمشي على الحالة بس: بيعلّم إشعارات كل المساحات ومعاهم إشعارات الزمايل.
describe("الإشعارات", () => {
  // **تغيّرت القاعدة بقرار المالك (٢ يناير ١٢:٠٠):** الإشعار للمتجر مش لشخص. كل الصفوف بتتكتب
  // بـ`user_id = null`، ففلتر `.eq("user_id", uid)` على القراءة كان بيرجّع صفر صف والشاشة تقول «مفيش
  // إشعارات» والقاعدة فيها ٥٠. القراية بقت محدودة بالمتجر (والـRLS بيحدد مين عضو)، و«مقروء» بقى صف في
  // `notification_reads` لكل مستخدم — يعني الحد على المستخدم اتحرك من القراءة للقراءة-الشخصية.
  it("القراية محدودة بالمتجر، والمقروء محدود بالمستخدم", () => {
    const screen = readFileSync(join(root, "app/notifications/page.tsx"), "utf8");
    expect(screen.match(/\.eq\("workspace_id", workspaceId\)/g)?.length ?? 0).toBeGreaterThanOrEqual(1);
    expect(screen).toContain('from("notification_reads")');
    expect(screen).toContain("notification_id,user_id");
    // وفلتر المستخدم مابقاش على الإشعارات نفسها — بيبقى على `notification_reads` بس.
    const notificationsRead = screen.slice(screen.indexOf('from("notifications")'), screen.indexOf("if (readError)"));
    expect(notificationsRead).not.toContain('"user_id"');
  });
});
