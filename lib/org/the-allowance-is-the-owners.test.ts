// The allowance was in a row every member of the organization can read.
//
// `organization_settings` is readable by any member (`is_org_member`) and it carried `monthly_token_budget`
// and `tokens_used`. That only looked safe while an invited member was not an org member at all — the state
// `0190` ends. The money moved to its own owner-only row, and a member asks one function for what is left.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allowanceNotInstalled, quotaAsBudget } from "./settings";
import { readAllowance } from "./quota";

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
      expect(source).toContain("readAllowance(");
      expect(source).not.toContain('select("monthly_token_budget,tokens_used")');
    }
  });

  it("شاشة المنظمة مابتقراش الحصة غير لما تكون ظاهرة", () => {
    const page = read("app/org/page.tsx");
    expect(page).toContain('from("organization_usage")');
    expect(page).toContain("usageVisible ? <Badge");
    // الحقل بقى **ظاهر ومقفول** بدل ما يختفي: عضو مشاهد لازم يشوف إن فيه سقف ميزانية، ويعرف إنه مش
    // من حقه، بدل ما يستنتج إن المنتج مافيهوش الحاجة دي.
    expect(page).toContain("disabled={!usageVisible}");
    expect(page).toContain("سقف الميزانية بيتعدّل من حساب المالك");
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

  it("التلات راوتس بتقرا الحصة من مكان واحد، والغياب مش خطأ 500", () => {
    // The two diagnostics spend a model call too: a cheap call that skips the allowance becomes an
    // expensive one the moment someone puts it in a loop.
    for (const path of [
      "app/api/landing/generate/route.ts",
      "app/api/playground/route.ts",
      "app/api/benchmark/run/route.ts",
      "app/api/model/probe/route.ts",
      "app/api/ai/check/route.ts",
    ]) {
      const source = read(path);
      expect(source).toContain("readAllowance(");
      // مفيش راوت بيقرا الدالة لوحده ولا بيحوّل الرد بنفسه.
      expect(source).not.toContain('rpc("organization_quota_left"');
      expect(source).not.toContain("quotaAsBudget(");
    }
    const quota = read("lib/org/quota.ts");
    expect(quota).toContain('rpc("organization_quota_left"');
    expect(quota).toContain("allowanceNotInstalled(");
    expect(quota).toContain("quotaAsBudget(");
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

describe("null في حاجة مالية = مش عارف، مش سماح", () => {
  const reader = (left: { data: unknown; error: unknown }, org: { data: unknown; error: unknown }) => ({
    rpc: async () => left,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => org }) }) }),
  });

  it("مفيش ميزانية والعضوية متأكدة → مفيش سقف، والنداء بيمشي", async () => {
    const allowance = await readAllowance(reader({ data: null, error: null }, { data: { id: "org-1" }, error: null }), "org-1");
    expect(allowance).toEqual({ state: "known", budget: null });
  });

  it("مفيش سقف بس العضوية مش مقروءة → رفض", async () => {
    const allowance = await readAllowance(reader({ data: null, error: null }, { data: null, error: null }), "org-1");
    expect(allowance.state).toBe("refused");
  });

  it("قراية العضوية نفسها فشلت → رفض", async () => {
    const allowance = await readAllowance(reader({ data: null, error: null }, { data: null, error: { code: "42501" } }), "org-1");
    expect(allowance.state).toBe("refused");
  });

  it("الفاضل اللي رجع بيتحوّل لسقف من غير اختراع مصروف", async () => {
    const allowance = await readAllowance(reader({ data: "250", error: null }, { data: null, error: null }), "org-1");
    expect(allowance).toEqual({ state: "known", budget: { monthly_token_budget: 250, tokens_used: 0 } });
  });

  it("الدالة لسه مش موجودة → النداء بيمشي من غير سقف", async () => {
    const allowance = await readAllowance(
      reader({ data: null, error: { code: "PGRST202", message: "Could not find the function public.organization_quota_left" } }, { data: null, error: null }),
      "org-1",
    );
    expect(allowance).toEqual({ state: "known", budget: null });
  });

  it("عطل حقيقي في القراية → رفض", async () => {
    const allowance = await readAllowance(reader({ data: null, error: { code: "", message: "fetch failed" } }, { data: null, error: null }), "org-1");
    expect(allowance.state).toBe("refused");
  });

  it("مساحة بره أي مؤسسة مالهاش سقف مؤسسة", async () => {
    const allowance = await readAllowance(reader({ data: null, error: null }, { data: null, error: null }), "");
    expect(allowance).toEqual({ state: "known", budget: null });
  });
});

describe("العدّاد اللي السقف بيتحسب منه", () => {
  it("العدّاد بيتكتب في الصف اللي الدالة بتقراه، مش في العمود القديم", () => {
    // `organization_settings.tokens_used` فضل موجود بعد `0191`، فكتابة فيه بتنجح وبتقول «تم» والرقم اللي
    // الحصة بتتحسب منه ما بيتحركش — سقف مستحيل يتوصل.
    const tick = read("app/api/jobs/tick/route.ts");
    expect(tick).toContain('from("organization_usage").upsert');
    expect(tick).not.toContain('from("organization_settings").upsert');
    const quota = read("lib/org/quota.ts");
    expect(quota).toContain('rpc("organization_quota_left"');
  });

  it("مفيش كود بيقرا العمودين القديمين من إعدادات المنظمة", () => {
    for (const path of ["app/api/jobs/tick/route.ts", "app/api/benchmark/run/route.ts", "app/org/page.tsx"]) {
      expect(read(path)).not.toContain('select("monthly_token_budget,tokens_used")');
    }
  });
});

describe("الكود اللي بيصرف ومش موصول", () => {
  it("executeStage مكتوب عليه إنه مش منادي من أي راوت، ومحدش يفتكره المسار الشغّال", () => {
    const source = read("lib/runs/execute.ts");
    const at = source.indexOf("export async function executeStage");
    expect(at).toBeGreaterThan(0);
    const above = source.slice(Math.max(0, at - 900), at);
    expect(above).toContain("not called by any route today");
    expect(above).toContain("readAllowance");
  });
});
