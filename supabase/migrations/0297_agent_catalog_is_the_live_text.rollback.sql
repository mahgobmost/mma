-- 0297 rollback: النصوص اللي كانت في الكتالوج قبل المايغريشن بترجع بالحرف من الجدول اللي حفظها.
-- مفيش صف بيتشال ومفيش وكيل بيتمسح — النص القديم بس هو اللي بيرجع.
begin;

update public.agent_catalog c
   set source_text = b.source_text,
       updated_at = now()
  from public.agent_catalog_backup_pre_refresh b
 where b.key = c.key;

commit;
