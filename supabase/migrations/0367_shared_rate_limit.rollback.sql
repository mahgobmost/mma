-- رجوع 0367: الجدول والدالة. أي عدّاد موجود بيضيع، وده مقبول: العدّاد بيتصفّر كل نافذة أصلًا.
begin;
drop function if exists public.rate_limit_take(text, integer, integer);
drop table if exists public.rate_limits;
commit;
