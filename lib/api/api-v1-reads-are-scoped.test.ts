// القراية بالمفتاح: الدالة في القاعدة هي الحارس، فالاختبار بيقراها وبيتحقق من الشكل اللي بيمنع التسريب.
//
// أربع حاجات لو أي واحدة غابت يبقى المفتاح بيقرا أكتر من حقه: `security definer` (لأن المتصل مالوش
// جلسة)، `search_path` مثبّت (وإلا جدول مؤقت يخطف الاسم)، شرط «المساحة جوّا منظمة المفتاح»، ومفيش تنفيذ
// ديناميكي (اللي بيحوّل اسم مورد لمفتاح حقن).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const sql = readFileSync(join(root, "supabase/migrations/0490_api_key_reads.sql"), "utf8");
const lower = sql.toLowerCase();

describe("0490 — قراية المفتاح", () => {
  it("definer بـsearch_path مثبّت، ومفيش تنفيذ ديناميكي", () => {
    expect(lower).toContain("security definer");
    expect(lower).toContain("set search_path = 'public'");
    expect(lower).not.toContain("execute format");
    expect(lower).not.toContain("execute '");
    expect(lower).not.toContain("current_setting");
  });

  it("بنتحقق بنفس دالة 0333، مش بنسخة تانية من القاعدة", () => {
    expect(lower).toContain("public.verify_api_key(p_hash, p_workspace)");
    // مفيش قراية مباشرة لجدول المفاتيح من الدالة: الهاش بيتقارن في مكان واحد.
    expect(lower).not.toContain("from organization_api_keys");
  });

  it("المساحة لازم تكون جوّا منظمة المفتاح، والافتراضي أقدم مساحة في المنظمة", () => {
    expect(lower).toContain("w.organization_id = v_org");
    expect(lower).toContain("order by w.created_at asc");
  });

  it("قراية بس: مفيش insert/update/delete على أي جدول", () => {
    expect(lower).not.toMatch(/\binsert into\b/);
    expect(lower).not.toMatch(/\bupdate\s+public\./);
    expect(lower).not.toMatch(/\bdelete from\b/);
  });

  it("المنح: anon و authenticated بس، ومفيش PUBLIC", () => {
    expect(lower).toContain("revoke all on function public.api_v1_read(text, uuid, text, int) from public");
    expect(lower).toContain("grant execute on function public.api_v1_read(text, uuid, text, int) to anon, authenticated");
  });

  it("الحد الأقصى مقصوص في القاعدة كمان، مش في التطبيق بس", () => {
    expect(lower).toContain("least(greatest(coalesce(p_limit, 50), 1), 200)");
  });

  it("السقوط بيقول «مش موجود» مش تفصيل", () => {
    expect(lower).toContain("if v_key is null or v_org is null then");
    expect(lower).toContain("return null;");
  });

  it("الرولباك موجود", () => {
    const rollback = join(root, "supabase/rollbacks/0490_api_key_reads_rollback.sql");
    expect(existsSync(rollback)).toBe(true);
    expect(readFileSync(rollback, "utf8")).toContain("drop function if exists public.api_v1_read");
  });
});
