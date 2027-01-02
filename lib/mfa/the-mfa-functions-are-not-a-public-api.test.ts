import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const migration = readFileSync("supabase/migrations/0418_mfa_functions_service_role.sql", "utf8");
const server = readFileSync("lib/mfa/server.ts", "utf8");

function routes(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (name.endsWith(".ts") && !name.includes(".test.")) out.push(path);
  }
  return out;
}

describe("دوال المصادقة الثانية مش واجهة للمستخدم", () => {
  it("الميجريشن بيسحب من authenticated/anon/public ويمنح service_role", () => {
    expect(migration).toContain("revoke all on function %s from authenticated");
    expect(migration).toContain("revoke all on function %s from anon");
    expect(migration).toContain("revoke all on function %s from public");
    expect(migration).toContain("grant execute on function %s to service_role");
  });
  it("كل نداء mfa_* في الراوتات بيمشي بمفتاح الخدمة، مش بكلاينت المستخدم", () => {
    for (const path of routes("app/api/mfa")) {
      const text = readFileSync(path, "utf8");
      // أي نداء لسه على كلاينت المستخدم = 42501 بعد السحب.
      expect(text, path).not.toMatch(/who\.client\.rpc\("mfa_/);
    }
    expect(server).toContain('mfaClient().rpc("mfa_state"');
    expect(server).toContain("export function mfaClient()");
  });
});
