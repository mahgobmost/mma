// الأرشفة كانت **إخفاء**: «أرشفة» بيكتب `archived_at`، ودالة `orders_page` بتقصّ `archived_at is null`،
// ومفيش تاب بيرجّع المؤرشف — فالأوردر يختفي من القايمة ومن `?tab=archived` كمان (التاب مكانش موجود
// أصلًا، فالحقل بيرجع لـ«كل الطلبات»). الحارس بيثبت تلات حاجات: التاب موجود، والشاشة بتطلب المؤرشف من
// نفس الدالة، والميغريشن اللي بيفتحه موجود برقم وrollback.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TABS } from "./parity";

const root = process.cwd();

describe("المؤرشف بيتشاف تاني", () => {
  it("فيه تاب اسمه المؤرشف في القايمة", () => {
    const tab = TABS.find((item) => item.id === "archived");
    expect(tab).toBeTruthy();
    expect(tab!.label).toBe("المؤرشف");
    expect(tab!.kind).toBe("archived");
  });

  it("الشاشة بتطلب المؤرشف من نفس الدالة على نفس المساحة", () => {
    const page = readFileSync(join(root, "app/orders/page.tsx"), "utf8");
    expect(page).toContain('rpc("orders_page"');
    expect(page).toContain('...(tab === "archived" ? { p_archived: true } : {})');
    // والتاب نفسه بيروح `all`: `archived` مش حالة، فتمريره كان بيصفّي كل حاجة ويرجّع صفر صفوف.
    expect(page).toContain('p_tab: tab === "archived" ? "all" : tab,');
    // البارامتر مابيتبعتش على التابات التانية: الدالة القديمة بترفض أي بارامتر مش عارفاه.
    expect(page).not.toContain("p_archived: false");
  });

  it("الميغريشن بيفتح المؤرشف بشرط واحد على archived_at", () => {
    const sql = readFileSync(join(root, "supabase/migrations/0198_orders_page_archived.sql"), "utf8");
    expect(sql).toContain("p_archived boolean default false");
    expect(sql).toContain("then o.archived_at is not null else o.archived_at is null");
    // نفس الدالة، بنفس الأعمدة: مفيش `o.*` في الكود (الشرح في التعليقات بيتشال قبل الفحص).
    const code = sql.split("\n").filter((line) => !line.trim().startsWith("--")).join("\n");
    expect(code).not.toMatch(/select\s+o\.\*/);
    expect(sql).toContain("security invoker");
  });

  it("وليه rollback بيرجّع 0196 بالحرف", () => {
    const rollback = join(root, "supabase/migrations/0198_orders_page_archived.rollback.sql");
    expect(existsSync(rollback)).toBe(true);
    const sql = readFileSync(rollback, "utf8");
    expect(sql).toContain("drop function if exists orders_page(text, text, int, int, text, text, text, date, date, boolean);");
    expect(sql).toContain("where o.archived_at is null");
    expect(sql).not.toContain("p_archived");
  });
});
