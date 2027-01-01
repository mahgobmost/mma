// الحارس: دوال إعدادات الشحن مالهاش EXECUTE لـPUBLIC/anon في 0342، والترجيع بيرجّعها،
// و`workspace_has_storefront` **مسيبة** لأن سياسات المتجر العام للزوار بتستخدمها.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const CLOSED = ["store_rules", "store_shipping_rules", "store_shipping_rates"];
const OPEN_ON_PURPOSE = "workspace_has_storefront";
const up = readFileSync(join(process.cwd(), "supabase/migrations/0342_revoke_anon_store_settings.sql"), "utf8");
const down = readFileSync(join(process.cwd(), "supabase/migrations/0342_revoke_anon_store_settings.rollback.sql"), "utf8");

describe("0342 — إعدادات الشحن مش لـanon", () => {
  it("revokes every shipping function from public and from anon", () => {
    for (const fn of CLOSED) {
      expect(up).toContain(`revoke execute on function public.${fn}(uuid) from public;`);
      expect(up).toContain(`revoke execute on function public.${fn}(uuid) from anon;`);
    }
  });

  it("keeps the signed-in merchant working", () => {
    for (const fn of CLOSED) expect(up).toContain(`grant execute on function public.${fn}(uuid) to authenticated, service_role;`);
  });

  it("does not close the function the public storefront needs", () => {
    expect(up).not.toContain(`revoke execute on function public.${OPEN_ON_PURPOSE}`);
  });

  it("has a rollback that puts them back", () => {
    for (const fn of CLOSED) expect(down).toContain(`grant execute on function public.${fn}(uuid) to public;`);
  });
});
