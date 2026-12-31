// The account is closed, and the API keeps answering it for an hour.
//
// Banning the login stops the next refresh, but the access token in the browser is checked by signature, so it
// stays valid until it expires. The guard is one place — the middleware — rather than a line in every route.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { closedAccount, forgetClosureCache, subjectOf } from "./closed-account";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

const jwt = (claims: Record<string, unknown>) => `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y`;

beforeEach(() => forgetClosureCache());

describe("الحارس المركزي للحساب المقفول", () => {
  it("بيقرا الشخص من التوكن من غير ما يتحقق منه", () => {
    expect(subjectOf(jwt({ sub: "user-1" }))).toBe("user-1");
    expect(subjectOf("not-a-token")).toBeNull();
    expect(subjectOf(jwt({}))).toBeNull();
  });

  it("الحساب المقفول بيترفض", async () => {
    expect(await closedAccount(jwt({ sub: "u1" }), 1000, async () => true)).toBe(true);
  });

  it("الرد بيتخزن دقيقة، فمفيش قراية على كل نداء", async () => {
    let calls = 0;
    const ask = async () => {
      calls += 1;
      return true;
    };
    await closedAccount(jwt({ sub: "u2" }), 0, ask);
    await closedAccount(jwt({ sub: "u2" }), 30_000, ask);
    expect(calls).toBe(1);
    await closedAccount(jwt({ sub: "u2" }), 61_000, ask);
    expect(calls).toBe(2);
  });

  it("قراية فشلت مش بتتحفظ ومش بتقفل التطبيق على الكل", async () => {
    let calls = 0;
    const ask = async () => {
      calls += 1;
      return null;
    };
    expect(await closedAccount(jwt({ sub: "u3" }), 0, ask)).toBe(false);
    expect(await closedAccount(jwt({ sub: "u3" }), 1, ask)).toBe(false);
    // مش متخزنة، فالسؤال بيتكرر بدل ما «مش عارف» تتحول لقرار دايم.
    expect(calls).toBe(2);
  });

  it("الميدلوير بيسأل الحارس قبل أي راوت API", () => {
    const middleware = read("middleware.ts");
    expect(middleware).toContain("closedAccount(token)");
    expect(middleware).toContain('code: "account_closed"');
    expect(middleware).toContain("status: 403");
  });
});

describe("حذف الحساب بيعمّي الهوية مش الفواتير", () => {
  // `0194` is the live definition: it replaces `0192`'s function, and it is the one that has to anonymise.
  const sql = read("supabase/migrations/0194_anonymize_account.sql");

  it("بيحوّل الإيميل لعنوان ميت وبيفكّ حجزه", () => {
    expect(sql).toContain("closed+' || v_uid::text || '@invalid.local'");
    expect(sql).toContain("encrypted_password = ''");
  });

  it("بينضّف identities وبيمسح رقم التليفون", () => {
    expect(sql).toContain("delete from auth.identities where user_id = v_uid");
    expect(sql).toContain("phone = null");
  });

  it("بيمسح اسم المساحة والمؤسسة", () => {
    expect(sql).toContain("'workspace-closed-'");
    expect(sql).toContain("'org-closed-'");
  });

  it("الصف وaccount_closure بيفضلوا", () => {
    expect(sql).toContain("insert into public.account_closure (user_id) values (v_uid)");
    expect(sql).not.toContain("delete from auth.users");
  });

  it("بيحظر صف الدخول وبيمسح الجلسات فورًا", () => {
    // 'infinity' makes GoTrue answer 500 instead of «account closed»: a date far out is what it accepts.
    expect(sql).toContain("banned_until = '2999-01-01T00:00:00Z'");
    expect(sql).not.toContain("'infinity'");
    expect(sql).toContain("delete from auth.sessions");
    expect(sql).toContain("delete from auth.refresh_tokens");
  });

  it("مابيلمسش جدول فلوس", () => {
    for (const table of ["landing_orders", "store_returns", "stage_calls"]) {
      expect(sql).not.toContain(`delete from public.${table}`);
      expect(sql).not.toContain(`update public.${table}`);
    }
  });

  it("بيقفل المساحات ويشيل المدعوين", () => {
    expect(sql).toContain("update public.workspaces set deleted_at = now()");
    expect(sql).toContain("user_id <> v_uid");
  });
});
