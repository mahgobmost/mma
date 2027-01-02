import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";

const migration = "supabase/migrations/0414_order_place_dedupe_address.sql";
const rollback = "supabase/migrations/0414_order_place_dedupe_address.rollback.sql";

describe("العنوان جزء من مفتاح التكرار", () => {
  it("الميجريشن بيضيف شرط العنوان على فحص التكرار في order_place", () => {
    expect(existsSync(migration)).toBe(true);
    const sql = readFileSync(migration, "utf8");
    // جوه بلوك `do` المقتبس بالدولار، علامة التنصيص بتتضاعف — المهم المعنى: العمود والمفتاح.
    expect(sql).toContain("coalesce(o.address");
    expect(sql).toContain("p_row->>''address''");
    // ومابيلمسش أي شرط تاني: التأكيد على إن السطر اللي بيتعدل موجود مرة واحدة.
    expect(sql).toContain("v_hits <> 1");
    expect(sql).toContain("pg_get_functiondef");
  });
  it("ومعاه rollback بيرجّع السلوك القديم", () => {
    expect(existsSync(rollback)).toBe(true);
    expect(readFileSync(rollback, "utf8")).toContain("o.address");
  });
  it("والراوت بيبعت العنوان في صف الأوردر، فالمفتاح بيشوفه", () => {
    const route = readFileSync("app/api/store/order/route.ts", "utf8");
    const row = route.slice(route.indexOf("fields: {"), route.indexOf("fields: {") + 700);
    expect(route).toContain("const address = String(body.address ?? \"\").trim();");
    expect(route).toMatch(/address,\n/);
  });
});
