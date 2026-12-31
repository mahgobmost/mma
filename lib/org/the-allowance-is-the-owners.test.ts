// The allowance was in a row every member of the organization can read.
//
// `organization_settings` is readable by any member (`is_org_member`) and it carried `monthly_token_budget`
// and `tokens_used`. That only looked safe while an invited member was not an org member at all — the state
// `0190` ends. The money moved to its own owner-only row, and a member asks one function for what is left.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allowanceNotInstalled, quotaAsBudget } from "./settings";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("حصة المنظمة للمالك", () => {
  it("الميجريشن بيفصل العمودين ويقفل الصف على المالك", () => {
    const sql = read("supabase/migrations/0191_organization_usage.sql");
    expect(sql).toContain("create table if not exists public.organization_usage");
    expect(sql).toContain("public.has_permission(organization_id, 'org.manage')");
    expect(sql).toContain("create or replace function public.organization_quota_left");
    expect(sql).toContain("security definer");
    // The function answers with the difference and nothing else.
    expect(sql).toContain("greatest(u.monthly_token_budget - coalesce(u.tokens_used, 0), 0)");
  });

  it("الراوتس بتسأل الدالة، مش الأعمدة", () => {
    for (const path of ["app/api/landing/generate/route.ts", "app/api/playground/route.ts"]) {
      const source = read(path);
      expect(source).toContain('rpc("organization_quota_left"');
      expect(source).not.toContain('select("monthly_token_budget,tokens_used")');
    }
  });

  it("شاشة المنظمة مابتقراش الحصة غير لما تكون ظاهرة", () => {
    const page = read("app/org/page.tsx");
    expect(page).toContain('from("organization_usage")');
    expect(page).toContain("usageVisible ? <Badge");
    expect(page).toContain("usageVisible ? (");
  });

  it("«الفاضل» بيتحوّل لسقف من غير اختراع مصروف", () => {
    expect(quotaAsBudget(0)).toEqual({ monthly_token_budget: 0, tokens_used: 0 });
    expect(quotaAsBudget("250")).toEqual({ monthly_token_budget: 250, tokens_used: 0 });
    // No ceiling, or a member asking about someone else's organization.
    expect(quotaAsBudget(null)).toBeNull();
    expect(quotaAsBudget(undefined)).toBeNull();
  });
});

describe("ميجريشن أول، كود بعده", () => {
  it("غياب الجدول أو الدالة مش عطل — النداء بيمشي من غير سقف", () => {
    // `0191` بيوصل القاعدة بإيد حد تاني، فالنشرة ممكن تسبقه. الحالة دي هي نفس الحالة اللي كان عليها
    // الراوت قبل ما الحصة توجد، ومش سبب لرفض كل نداء موديل.
    expect(allowanceNotInstalled({ code: "PGRST202", message: "Could not find the function public.organization_quota_left(p_org) in the schema cache" })).toBe(true);
    expect(allowanceNotInstalled({ code: "42P01", message: 'relation "public.organization_usage" does not exist' })).toBe(true);
    expect(allowanceNotInstalled({ code: "42883", message: "function organization_quota_left(uuid) does not exist" })).toBe(true);
    // الرفض والانقطاع عطل حقيقي، وبيفضل يرفض النداء.
    expect(allowanceNotInstalled({ code: "42501", message: "permission denied for table organization_usage" })).toBe(false);
    expect(allowanceNotInstalled({ code: "", message: "fetch failed" })).toBe(false);
    expect(allowanceNotInstalled(null)).toBe(false);
    expect(allowanceNotInstalled(undefined)).toBe(false);
  });

  it("التلات راوتس بتستحمل غياب الميجريشن قبل ما ترفض", () => {
    for (const path of ["app/api/landing/generate/route.ts", "app/api/playground/route.ts", "app/api/benchmark/run/route.ts"]) {
      const source = read(path);
      expect(source).toContain('rpc("organization_quota_left"');
      expect(source).toContain("allowanceNotInstalled(");
      // الغياب بيتحوّل لـ«مفيش سقف»، مش لخطأ 500.
      expect(source).toContain("quotaAsBudget(");
    }
  });

  it("شاشة المنظمة بتقول «مش متاحة» بدل ما السطر يختفي", () => {
    const page = read("app/org/page.tsx");
    expect(page).toContain("usageUnavailable");
    expect(page).toContain("الحصة مش متاحة دلوقتي");
    expect(page).toContain("allowanceNotInstalled(usageRead.error)");
  });

  it("الحفظ بيتأكد من صف الإعدادات في كل الحالات، مش لما الحصة تكون مخفية بس", () => {
    const page = read("app/org/page.tsx");
    expect(page).toContain("const settingsSaved =");
    expect(page).toContain("else if (!settingsSaved)");
    // الفحص مربوط بكتابة الإعدادات نفسها، مش بشرط الحصة.
    expect(page).toContain("if (write.error) setError(humanWriteError(write.error));\n    else if (!settingsSaved)");
  });
});
