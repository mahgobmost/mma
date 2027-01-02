// /orders — الترقيم بالمفتاح.
//
// الشاشة كانت بتنادي `orders_page(p_limit, p_offset)` وتقول «١–٢٥ من ١٢٠٠». الرقم ده صح في لحظة القراية
// وبيبقى غلط بعدها: `p_offset` بيقول للقاعدة «عدّي كل اللي قبله»، فأوردر جديد بيتعمل وسط الترقيم بيزحّ
// كل الصفحات — أوردر بيظهر في صفحتين وأوردر بيغيب. الديسك ده بيشتغل على أوردرات بتتولد طول اليوم، فده
// مش احتمال نظري.
//
// الخوارزمية مقيسة في `lib/db/cursor.test.ts`. **الدالة نفسها مش مقيسة**: الميجريشن اتكتب في بيئة مفيش
// فيها قاعدة، فالتشغيل والقياس عند وكيل القاعدة — والعلامة دي في الملف نفسه.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/orders/page.tsx"), "utf8");
const migrationPath = join(process.cwd(), "supabase/migrations/0386_orders_page_cursor.sql");
const rollbackPath = join(process.cwd(), "supabase/migrations/0386_orders_page_cursor.rollback.sql");
const migration = existsSync(migrationPath) ? readFileSync(migrationPath, "utf8") : "";
const rollback = existsSync(rollbackPath) ? readFileSync(rollbackPath, "utf8") : "";

describe("شاشة الأوردرات", () => {
  it("بتنادي الدالة بالمفتاح، مش بالـoffset", () => {
    expect(page).toContain('rpc("orders_page_cursor"');
    expect(page).toContain("p_after_created_at: cursor ? cursor.key : null");
    expect(page).toContain("p_after_id: cursor ? cursor.id : null");
    expect(page).not.toContain("p_offset: page * PAGE_SIZE");
  });

  it("مفيش أرقام صفحات: زرارين ومفتاح", () => {
    expect(page).not.toContain("pageWindow(");
    expect(page).toContain("disabled={loading || !hasMore}");
    expect(page).toContain("disabled={loading || !trail.length}");
    expect(page).toContain("في الأقدم");
  });

  it("المفتاح في اللينك", () => {
    expect(page).toContain('decodeCursor(p.get("after"))');
    expect(page).toContain('p.set("after", encoded)');
  });

  it("العدّاد بيقول اللي في الصفحة واللي بعده — مش رقم كلي", () => {
    expect(page).toContain("أوردر في الصفحة دي");
    expect(page).not.toContain("من ${total}");
  });

  it("أي فلتر بيرجّع لأول صفحة — المفتاح القديم مايفضلش شغّال", () => {
    expect(page).toContain("const resetPaging = useCallback(() => {");
    expect(page).not.toContain("setPage(");
  });
});

describe("ميجريشن الأوردرات", () => {
  it("الملف موجود، ومعه rollback في نفس الدفعة", () => {
    expect(migration.length).toBeGreaterThan(1000);
    expect(rollback.length).toBeGreaterThan(100);
    expect(rollback).toContain("drop function if exists public.orders_page_cursor");
    expect(rollback).toContain("drop function if exists public.orders_page_risk_cursor");
    expect(rollback).toContain("drop index if exists public.landing_orders_workspace_created_id_idx");
  });

  it("معلّم إنه مش مقيس — مش مدّعي إنه متشغّل", () => {
    expect(migration).toContain("**مش مقيس.**");
  });

  it("المفتاح (created_at, id) في الدالتين، بنفس ترتيب الصفحة", () => {
    expect(migration).toContain("(o.created_at, o.id) < (v_after, v_after_id)");
    expect(migration).toContain("(b.created_at, b.id) < (p_after_created_at, p_after_id)");
    expect(migration).toContain("limit (v_lim + 1)");
  });

  it("حارس المساحة زي ما هو، والعدّ الكلي اتشال", () => {
    expect(migration).toContain("public.is_workspace_member(p_workspace_id)");
    expect(migration).toContain("current_setting('role', true) = 'service_role'");
    expect(migration).not.toContain("v_total");
    expect(migration).toContain("'has_more'");
  });

  it("الفهرس اللي المفتاح بيمشي عليه", () => {
    expect(migration).toContain("landing_orders_workspace_created_id_idx");
    expect(migration).toContain("(workspace_id, created_at desc, id desc)");
  });
});
