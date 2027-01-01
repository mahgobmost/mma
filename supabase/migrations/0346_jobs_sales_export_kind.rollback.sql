-- رجوع: نوع المهمة بيتشال، وصفوفه تتمسح الأول (وإلا القيد الجديد يرفض الوجود).
delete from jobs where kind = 'sales_export';
alter table jobs drop constraint if exists jobs_kind_check;
alter table jobs add constraint jobs_kind_check
  check (kind in ('research','strategy','assets','optimization','report','export','autofill'));
