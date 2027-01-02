import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// عقد الراوت والجدول — الحاجات اللي لو اتشالت بيرجع عيب صامت:
//   ١. الراوت يبقى داخلي (من غير الهيدر الداخلي = ٤٠٣).
//   ٢. القراءة بحساب الخدمة، مش بتوكن مستخدم (اللي بيرجّع صفر صف ويقول «تمام»).
//   ٣. الكتابة من الدالة وحدها، والجدول مالوش سياسة RLS.
//   ٤. مفتاح واحد مفتوح لكل تنبيه (التكرار بيزوّد العدّاد).
const root = process.cwd();
const route = readFileSync(join(root, "app", "api", "jobs", "alerts", "route.ts"), "utf8");
const migrationFile = readdirSync(join(root, "supabase", "migrations")).find((n) => n.endsWith("_ops_alerts.sql"));
if (!migrationFile) throw new Error("مفيش ميجريشن اسمه بينتهي بـ_ops_alerts.sql");
const migration = readFileSync(join(root, "supabase", "migrations", migrationFile), "utf8");

describe("راوت التنبيهات", () => {
  it("داخلي: بيستخدم internalCron ويرفض بـ403", () => {
    expect(route).toContain("internalCron(");
    expect(route).toContain("internal_only");
    expect(route).toContain("403");
  });

  it("بيقرا بحساب الخدمة مش بتوكن مستخدم", () => {
    expect(route).toContain("runWriter(");
    expect(route).toContain("service_key_missing");
  });

  it("الرن المستني موافقة مش «واقف»", () => {
    expect(route).toContain('eq("status", "running")');
    // الاستعلام نفسه مايستهدفش `paused_approval` — ده رن مستني إنسان، مش واقف.
    expect(route).not.toContain('eq("status", "paused_approval")');
  });

  it("الرقم الغايب null وبسببه، مش صفر", () => {
    expect(route).toContain("errorEventsLastHour: null");
    expect(route).toContain("unmeasured(metrics)");
  });
});

describe("جدول ops_alerts", () => {
  it("مفتاح واحد مفتوح لكل تنبيه", () => {
    expect(migration).toContain("create unique index if not exists ops_alerts_one_open_per_key");
    expect(migration).toContain("where status = 'open'");
  });

  it("فيه العدّاد ووقت آخر مشاهدة", () => {
    expect(migration).toContain("count integer not null default 1");
    expect(migration).toContain("last_seen_at timestamptz not null default now()");
  });

  it("RLS مفعّل: مفيش سياسة كتابة، والقراءة لأدمن المنصة بس", () => {
    expect(migration).toContain("alter table public.ops_alerts enable row level security");
    // الكتابة من الدالة وحدها (service_role بيتخطى RLS) — أي سياسة insert/update/delete تفتح الباب للتطبيق.
    expect(migration).not.toMatch(/for\s+(insert|update|delete|all)\b/i);
    // والقراءة لازم يكون ليها سياسة: RLS بلا سياسة قراءة = صفر صف بلا خطأ، والشاشة تقول «مفيش تنبيه»
    // وهي أصلًا مش قادرة تقرا. الشرط نفس شرط الراوت بالظبط.
    expect(migration).toContain("ops_alerts_read_admin");
    expect(migration).toContain("public.is_platform_admin()");
  });

  it("التكرار بيزوّد العدّاد مش بيفتح صف", () => {
    expect(migration).toContain("count = public.ops_alerts.count + 1");
    expect(migration).toContain("on conflict (key) where status = 'open' do update");
  });
});
