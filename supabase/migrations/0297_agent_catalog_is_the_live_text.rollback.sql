-- 0297 rollback: النص اللي كان في الكتالوج قبل المايغريشن بيرجع بالحرف من الجدول اللي حفظه.
-- النص جوّه `ver->>'source_text'`، فالإرجاع بـ`jsonb_set` — مفيش صف بيتشال ومفيش وكيل بيتمسح.
begin;

update public.agent_catalog c
   set ver = jsonb_set(c.ver, '{source_text}', to_jsonb(b.source_text)),
       updated_at = now()
  from public.agent_catalog_backup_pre_refresh b
 where b.key = c.key;

commit;
