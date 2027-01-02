import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// العيب المقيس: الكود بيبني `s:<session_id>` والقاعدة كانت بتكتب المعرّف خام، فكل جلسة عدّت التحقق من
// الراوت ما كانتش بتُرى موثّقة. الحارس ده بيمسك الشكلين مع بعض.
const sql = readFileSync("supabase/migrations/0417_mfa_session_key_shape.sql", "utf8");
const server = readFileSync("lib/mfa/server.ts", "utf8");

describe("مفتاح الجلسة شكل واحد", () => {
  it("الكود بيبني s:<session_id>", () => {
    expect(server).toContain("return `s:${id}`");
  });
  it("والقاعدة بتكتب نفس الشكل", () => {
    // جوه بلوك `do` المقتبس بالدولار، علامة التنصيص بتتضاعف.
    expect(sql).toContain("left(''s:'' || v_sid, 200)");
    // والتعديل موضعي بحارس: سطر الكتابة لازم يطابق مرة واحدة، وإلا الملف بيفشل.
    expect(sql).toContain("v_hits <> 1");
  });
  it("ومعاه rollback بيرجّع النسخة القديمة", () => {
    const back = readFileSync("supabase/migrations/0417_mfa_session_key_shape.rollback.sql", "utf8");
    expect(back).toContain("v_old  text := 'values (v_uid, left(v_sid, 200)");
  });
});
