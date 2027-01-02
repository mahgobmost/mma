-- الرجوع بيرجّع الجدول اللي اتشال (لو pg_cron موجود)، بنفس التوقيت اليومي.
begin;
do $reschedule$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('cleanup-retention', '0 4 * * *', 'select public.cleanup_retention(false)');
  end if;
end
$reschedule$;
commit;
