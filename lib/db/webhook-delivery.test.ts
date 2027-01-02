import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// حارس تسليم الـwebhooks كاختبار، مش كتعليق.
//
// اللي بيحرسه: إن التسليم المكرر مستحيل (قيد + `on conflict`)، إن التريجر مايقدرش يمنع أوردر عميل
// (استثناء ملغي جوّاه)، إن الأسرار مش مقروءة للتاجر (RLS بلا سياسة + منع الصلاحية)، وإن المحاولات
// محدودة بجدول فواصل متزايد وبعدها `failed`.
const root = process.cwd();
const SQL = readFileSync(join(root, "supabase/migrations/0384_webhooks_delivery.sql"), "utf8").toLowerCase();

describe("تسجيل الحدث", () => {
  it("قيد فريد على (endpoint, event) + on conflict do nothing", () => {
    expect(SQL).toContain("unique (endpoint_id, event_id)");
    expect(SQL).toMatch(/on conflict on constraint webhook_deliveries_once do nothing/);
  });

  it("التريجر على landing_orders بيشتغل بعد الإدخال", () => {
    expect(SQL).toMatch(/create trigger landing_orders_webhook\s+after insert on public\.landing_orders/);
  });

  it("التريجر مايقدرش يمنع أوردر عميل: استثناء ملغي", () => {
    const body = SQL.slice(SQL.indexOf("function public.webhook_enqueue_order"), SQL.indexOf("create trigger landing_orders_webhook"));
    expect(body).toContain("exception when others then");
    expect(body).toMatch(/return new;\s*end/);
    expect(body).toContain("raise warning");
  });
});

describe("الأسرار", () => {
  it("الجدول RLS مفعّل ومفيش سياسة واحدة عليه", () => {
    expect(SQL).toContain("alter table public.webhook_secrets enable row level security");
    expect(SQL).not.toMatch(/create policy[^;]*on public\.webhook_secrets/);
  });

  it("التاجر ممنوع يقرا الأسرار، والعامل بس مسموح", () => {
    expect(SQL).toContain("revoke all on public.webhook_secrets from anon, authenticated");
    expect(SQL).toContain("grant select on public.webhook_secrets to service_role");
  });

  it("مفتاح التشفير إلزامي: غيابه بيرمي webhook_key_missing", () => {
    expect(SQL).toContain("current_setting('app.webhook_key', true)");
    expect(SQL).toContain("raise exception 'webhook_key_missing'");
    // وكل اللي بيكتب سر بيسأل عن المفتاح الأول.
    for (const fn of ["webhook_create_endpoint", "webhook_rotate_secret", "webhook_secret"]) {
      const start = SQL.indexOf(`function public.${fn}`);
      expect(start, fn).toBeGreaterThan(-1);
      const body = SQL.slice(start, SQL.indexOf("$$", SQL.indexOf("$$", start) + 2));
      expect(body, `${fn}: مفيش فحص للمفتاح`).toContain("webhook_key()");
    }
  });

  it("فك السر للـservice_role بس", () => {
    const start = SQL.indexOf("function public.webhook_secret");
    const body = SQL.slice(start, SQL.indexOf("$$", SQL.indexOf("$$", start) + 2));
    expect(body).toContain("webhook_secret_service_only");
    expect(SQL).toContain("revoke all on function public.webhook_secret(uuid) from public, anon, authenticated");
  });
});

describe("المحاولات والتعطيل", () => {
  it("٣ محاولات بفواصل ٦٠ ثم ٣٠٠", () => {
    expect(SQL).toContain("array[60, 300]");
    expect(SQL).toContain("max_attempts integer not null default 3");
  });

  it("بعد آخر محاولة الحالة failed", () => {
    const start = SQL.indexOf("function public.webhook_record");
    const body = SQL.slice(start, SQL.indexOf("$$", SQL.indexOf("$$", start) + 2));
    expect(body).toContain("v_status := 'failed'");
  });

  it("عدّاد الفشل بيتصفّر بأول نجاح، والتعطيل عند ٢٠ والسبب مكتوب", () => {
    const start = SQL.indexOf("function public.webhook_record");
    const body = SQL.slice(start, SQL.indexOf("$$", SQL.indexOf("$$", start) + 2));
    expect(body).toContain("consecutive_failures = 0");
    expect(body).toContain("consecutive_failures >= 20");
    expect(body).toContain("disabled_reason");
  });

  it("الاستلام بقفل صفوف: for update skip locked", () => {
    expect(SQL).toContain("for update skip locked");
  });
});

describe("المساحة", () => {
  it("قراية الـendpoints والتسليمات بالعضوية، والكتابة بدور تعديل", () => {
    expect(SQL).toMatch(/create policy webhook_endpoints_read on public\.webhook_endpoints for select to authenticated\s+using \(public\.is_workspace_member\(workspace_id\)\)/);
    expect(SQL).toMatch(/create policy webhook_deliveries_read on public\.webhook_deliveries for select to authenticated/);
    expect(SQL).toContain("public.is_workspace_editor(p_workspace_id)");
  });
});
