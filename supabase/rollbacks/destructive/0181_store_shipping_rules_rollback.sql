-- DESTRUCTIVE: drops store_shipping_rules, including any row written after 0181. Not for routine rollback: take a backup first.
--
-- 0181_store_shipping_rules_rollback.sql
--
-- الكود بيفضل شغال بعد الرجوع: `liveShippingRules` بترجع لجسم الصفحة
-- (`landing_pages.body.options.shippingRules`) لما الجدول أو الدالة مش موجودين — نفس السلوك اللي كان
-- قبل الmigration بالحرف. اللي بيضيع هو الصفوف اللي اتكتبت على الجدول بعد 0181، و`landing_pages`
-- مابتتغيّرش لا في الmigration ولا في الرجوع.
--
-- خد نسخة قبل التنفيذ:
--   create table store_shipping_rules_backup as select * from public.store_shipping_rules;

drop function if exists public.store_shipping_rules(uuid);
drop table if exists public.store_shipping_rules;
