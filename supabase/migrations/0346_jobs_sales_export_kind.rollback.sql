-- رجوع 0346 — من غير ما نمسح شغل تاجر.
--
-- الرجوع القديم كان `delete from jobs where kind = 'sales_export'`: على قاعدة فيها مهام تصدير حقيقية
-- ده بيمسح شغل التاجر وسجلّه. بدله: مهام التصدير بتتحوّل لنوع `export` (نوع موجود أصلًا في القيد)،
-- واللي لسه ماابتداش بيتلغى بصراحة، والسبب بيتكتب على الصف. الصفوف بتفضل موجودة، والقيد القديم بيرجع.
update jobs
   set kind = 'export',
       status = case when status in ('queued', 'running') then 'canceled' else status end,
       last_error = coalesce(last_error, 'rollback 0346: نوع sales_export اتشال')
 where kind = 'sales_export';

alter table jobs drop constraint if exists jobs_kind_check;
alter table jobs add constraint jobs_kind_check
  check (kind in ('research','strategy','assets','optimization','report','export','autofill'));
