import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// حارس ٠٣٦١ كاختبار، مش كتعليق.
//
// العيب اللي اتقفل: `orders_page()` من غير `p_workspace_id` كانت بترجّع أوردرات كل المساحات لأي مستخدم
// مسجّل (اتقاس: ١٠٢٦٢٨ صف من ١٠ مساحات). الإصلاح جوه الميجريشن، والاختبار اللي بيتأكد إنه فضل مكانه
// كان **تعليق SQL** — يعني أول `create or replace function` جديدة بتمسحه بلا ما حد يعرف.
//
// الاختبار ده بيقرا الميجريشنات بالترتيب وياخد آخر تعريف لكل دالة، ويتأكد إن الحارس لسه جواها.
// مابيحتاجش قاعدة: بيقيس الملف اللي بيتنفّذ فعلًا.
const MIGRATIONS = join(process.cwd(), "supabase", "migrations");

function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql") && !name.endsWith(".rollback.sql"))
    .sort();
}

function lastDefinition(fn: string): { file: string; body: string } | null {
  let found: { file: string; body: string } | null = null;
  for (const file of migrationFiles()) {
    const text = readFileSync(join(MIGRATIONS, file), "utf8");
    const pattern = new RegExp(`create\\s+(or\\s+replace\\s+)?function\\s+public\\.${fn}\\s*\\(`, "i");
    const match = pattern.exec(text);
    if (!match) continue;
    const start = text.indexOf("$function$", match.index);
    const end = start === -1 ? -1 : text.indexOf("$function$", start + "$function$".length);
    found = { file, body: start === -1 || end === -1 ? "" : text.slice(start, end) };
  }
  return found;
}

describe("حارس المستأجر في orders_page", () => {
  for (const fn of ["orders_page", "orders_page_risk"]) {
    it(`${fn}: آخر تعريف بيربط القراءة بعضوية المستخدم`, () => {
      const definition = lastDefinition(fn);
      expect(definition, `${fn} مش موجودة في أي ميجريشن`).not.toBeNull();
      const body = definition!.body.toLowerCase();
      expect(body, `${fn} في ${definition!.file}: مفيش فرع service_role`).toContain("current_setting('role', true) = 'service_role'");
      expect(body, `${fn} في ${definition!.file}: مفيش ربط بجدول memberships`).toContain("from public.memberships m");
      expect(body, `${fn} في ${definition!.file}: مفيش شرط على المستخدم الحالي`).toContain("m.user_id = auth.uid()");
      expect(body, `${fn} في ${definition!.file}: مفيش استبعاد العضوية المحذوفة`).toContain("m.deleted_at is null");
    });
  }

  it("العدّاد والصفحة الاتنين بيعدّوا على نفس الحارس", () => {
    const body = lastDefinition("orders_page")!.body.toLowerCase();
    // العدّ والصفوف استعلامان منفصلان، والاتنين لازم يبقوا محصورين — واحد بس معناه تسريب في العدّ.
    expect(body.split("from public.memberships m").length - 1).toBeGreaterThanOrEqual(2);
  });
});
