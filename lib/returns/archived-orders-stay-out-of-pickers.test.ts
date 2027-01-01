// الأرشفة بتسحب الأوردر من الشاشة عشان يخلص. لكن دايلوج «سجّل مرتجع» كان بيعرضه في قايمة الاختيار
// (آخر ١٠ أوردرات + نتايج البحث)، فأوردر متأرشف كان بيرجع للشغل من غير ما حد يطلبه. القاعدة: أي قراية
// بتبني **قايمة اختيار** أوردرات بتستبعد المؤرشف.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

describe("المؤرشف مابيدخلش قوايم الاختيار", () => {
  it("آخر ١٠ أوردرات في دايلوج المرتجع بتستبعد المؤرشف", () => {
    const page = readFileSync(join(root, "app/returns/page.tsx"), "utf8");
    const read = page.slice(page.indexOf('from("landing_orders")'));
    const query = read.slice(0, 400);
    expect(query).toContain('.eq("workspace_id", workspaceId)');
    expect(query).toContain('.is("archived_at", null)');
  });

  it("ونفس الحاجة على بحث الأوردر في نفس الدايلوج", () => {
    const route = readFileSync(join(root, "app/api/returns/orders/route.ts"), "utf8");
    const read = route.slice(route.indexOf('from("landing_orders")'));
    expect(read.slice(0, 500)).toContain('.is("archived_at", null)');
  });

  it("الاستبعاد على المؤرشف (`archived_at`) مش على `deleted_at`", () => {
    const page = readFileSync(join(root, "app/returns/page.tsx"), "utf8");
    const read = page.slice(page.indexOf('from("landing_orders")')).slice(0, 400);
    expect(read).not.toContain("deleted_at");
  });
});
