-- رجوع 0347 — بيمسح الجدول، بس مش بيمسح ملفات تصدير في السكوت.
--
-- `drop table` على جدول فيه دفعات معناها إن كل تصدير جاهز للتجار يضيع. فالرجوع بيقف ويقول العدد
-- واللي يتعمل: امسح الدفعات بقرار صريح (`delete from export_file_chunks`)، وبعدين شغّل الرجوع تاني.
do $rollback_guard$
begin
  if exists (select 1 from export_file_chunks) then
    raise exception '0347 rollback: فيه % صف في export_file_chunks — دي ملفات تصدير تجار. امسحها بقرار صريح الأول، وبعدين شغّل الرجوع.',
      (select count(*) from export_file_chunks);
  end if;
end
$rollback_guard$;

drop table if exists export_file_chunks;
