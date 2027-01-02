import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";

const migration = "supabase/migrations/0421_error_events_user_ref_is_the_caller.sql";
const normalise = "supabase/migrations/0422_order_place_address_is_normalised.sql";

describe("user_ref مربوط بالمستخدم اللي بيدرج", () => {
  it("سياسة restrictive بتفرض user_ref = auth.uid()", () => {
    expect(existsSync(migration)).toBe(true);
    const sql = readFileSync(migration, "utf8");
    // restrictive مش permissive: بتتجمع بـAND مع السياسات التانية، مابتوسّعهاش.
    expect(sql).toContain("as restrictive");
    expect(sql).toContain("with check (user_ref is not null and user_ref = auth.uid()::text)");
    expect(existsSync("supabase/migrations/0421_error_events_user_ref_is_the_caller.rollback.sql")).toBe(true);
  });
});

describe("مفتاح التكرار بيقارن عنوان مطبَّع", () => {
  it("مسافة زيادة مش أوردر جديد، والدالة بتتختار بالتوقيع", () => {
    const sql = readFileSync(normalise, "utf8");
    expect(sql).toContain("regexp_replace(btrim(lower(coalesce(o.address");
    expect(sql).toContain("pg_get_function_identity_arguments(p.oid) like 'p_row jsonb, p_lines jsonb%'");
    expect(sql).not.toContain("order by length(p.prosrc) desc");
    // والـrollback بيستخدم نفس النص بالحرف، وإلا مش هيلاقي حاجة.
    const back = readFileSync("supabase/migrations/0422_order_place_address_is_normalised.rollback.sql", "utf8");
    const wantLine = sql.slice(sql.indexOf("  v_want text := "), sql.indexOf("\n", sql.indexOf("  v_want text := ")));
    const wantValue = (wantLine.split(":= ")[1] ?? "").trim().replace(/;$/, "");
    // نفس النص بالحرف في الـrollback (تحت اسم v_new)، وإلا الرجوع مش هيلاقي الصف.
    expect(back).toContain(wantValue);
  });
});
