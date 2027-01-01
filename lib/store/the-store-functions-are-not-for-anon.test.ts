// الحارس: الأربع دوال اللي بتاخد workspace uuid مالهاش EXECUTE لـPUBLIC/anon في 0343، والترجيع بيرجّعها.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const FUNCTIONS = ["store_rules", "store_shipping_rules", "store_shipping_rates", "workspace_has_storefront"];
const up = readFileSync(join(process.cwd(), "supabase/migrations/0342_store_functions_not_for_anon.sql"), "utf8");
const down = readFileSync(join(process.cwd(), "supabase/migrations/0342_store_functions_not_for_anon.rollback.sql"), "utf8");

describe("0342 — الدوال الأربعة مش لـanon", () => {
  it("revokes every one of them from public and from anon", () => {
    for (const fn of FUNCTIONS) {
      expect(up).toContain(`revoke execute on function public.${fn}(uuid) from public;`);
      expect(up).toContain(`revoke execute on function public.${fn}(uuid) from anon;`);
    }
  });

  it("keeps the signed-in merchant working", () => {
    for (const fn of FUNCTIONS) expect(up).toContain(`grant execute on function public.${fn}(uuid) to authenticated, service_role;`);
  });

  it("has a rollback that puts them back", () => {
    for (const fn of FUNCTIONS) expect(down).toContain(`grant execute on function public.${fn}(uuid) to public;`);
  });
});
