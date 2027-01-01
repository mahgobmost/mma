// `agent_catalog` فضل بنص 02:38Z — قبل `0289`/`0290`/`0292`/`0293` كلهم. فكل مساحة جديدة كانت بتتزرع
// بتعليمة `agent_11` القديمة اللي مابتطلبش شعار ولا مكتبة ولا أسئلة، والبوابة بتطلبهم. الموديل كان
// بيتحاسب على عقد مش موجه له.
//
// القاعدة: نص واحد، مصدره `agent_versions` (اللي التشغيل بيقراه)، والكتالوج بياخده — والحارس بيقارن
// الـmd5 بالنص الرسمي، مش بيراجع بعينه.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_CATALOG } from "./catalog";

const sql = readFileSync(join(process.cwd(), "supabase/migrations/0297_agent_catalog_is_the_live_text.sql"), "utf8");
const rollback = readFileSync(join(process.cwd(), "supabase/migrations/0297_agent_catalog_is_the_live_text.rollback.sql"), "utf8");
const md5 = (text: string) => createHash("md5").update(text, "utf8").digest("hex");

describe("الكتالوج هو النص الفعّال", () => {
  it("نص agent_11 في الكود هو النص الرسمي بالـmd5", () => {
    const agent = AGENT_CATALOG.find((row) => row.key === "agent_11");
    expect(agent).toBeTruthy();
    // النص اللي `0292`/`0293` كتبوه، واللي البوابة بتقيس عليه.
    expect(md5(agent!.sourceText)).toBe("5942b91af3aa24a1901fb24ef40bb5eb");
  });

  it("والتعليمة بتطلب التلاتة اللي البوابة بتقيسهم", () => {
    const text = AGENT_CATALOG.find((row) => row.key === "agent_11")!.sourceText;
    expect(text).toContain("messaging.tagline");
    expect(text).toContain("messaging.cta_library");
    expect(text).toContain("messaging.faq");
  });

  it("والمايغريشن بتاخد من النص الفعّال، وبتحفظ القديم قبل ما تغيّر", () => {
    expect(sql).toContain("agent_catalog_backup_pre_refresh");
    // الأغلبية مش الأحدث: أحدث نص كان من مساحة اتزرعت بالقديم، فكان بيكسب دايمًا (UPDATE 0).
    expect(sql).toContain("row_number() over (partition by d.key order by count(*) desc, max(av.created_at) desc)");
    // الفعّالة بس: النسخ التاريخية بتعدّ ٢٩ للقديم مقابل ٢٦ للصح، فعدّ الكل بيختار القديم.
    expect(sql).toContain("av.is_active");
    expect(sql).toContain("join public.agent_definitions d on d.id = av.agent_definition_id");
    expect(sql).not.toContain("av.key");
    // النص جوّه `ver` — مفيش عمود `source_text` في الجدول، والمكتوب على عمود متخيَّل بيفشل على الحي.
    expect(sql).toContain("c.ver->>'source_text'");
    expect(sql).toContain("jsonb_set(c.ver, '{source_text}', to_jsonb(m.source_text))");
    expect(sql).toContain("catalog_without_any_text");
  });

  it("والـrollback بيرجّع النص القديم بالحرف، ومابيمسحش صفوف", () => {
    expect(rollback).toContain("agent_catalog_backup_pre_refresh");
    expect(rollback).toContain("jsonb_set(c.ver, '{source_text}', to_jsonb(b.source_text))");
    expect(rollback).not.toContain("delete from");
  });
});
