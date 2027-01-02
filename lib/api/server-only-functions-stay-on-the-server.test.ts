import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const migration = readFileSync("supabase/migrations/0419_alert_and_recover_are_server_only.sql", "utf8");
const alerts = readFileSync("app/api/jobs/alerts/route.ts", "utf8");
const cartOrder = readFileSync("app/api/store/cart-order/route.ts", "utf8");
const runs = readFileSync("lib/runs/bookkeeping.ts", "utf8");

describe("دوال الخادم مش واجهة للمستخدم", () => {
  it("الميجريشن بيسحب من authenticated/anon/public", () => {
    for (const role of ["authenticated", "anon", "public"]) {
      expect(migration).toContain(`revoke all on function %s from ${role}`);
    }
    expect(migration).toContain("grant execute on function %s to service_role");
    expect(migration).toContain("ops_alert_raise");
    expect(migration).toContain("cart_mark_recovered");
  });
  it("واللي بينادوهم بيعملوا بمفتاح الخدمة", () => {
    // التنبيهات: `runWriter()` = مفتاح الخدمة.
    expect(runs).toContain("SUPABASE_SERVICE_KEY");
    expect(alerts).toContain("runWriter()");
    // السلة: `publicReader()` = مفتاح الخدمة، مش كلاينت الزائر.
    expect(cartOrder).toContain('sb.rpc("cart_mark_recovered"');
    expect(cartOrder).toContain("const sb = publicReader();");
  });
});
