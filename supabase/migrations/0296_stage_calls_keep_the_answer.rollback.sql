-- 0296 rollback: العمودين بيتشالوا. سجل النداءات نفسه بيفضل — الصفوف اللي اتكتبت بتفضل بلا رد خام.
begin;

alter table public.stage_calls
  drop column if exists raw_text,
  drop column if exists raw_chars;

commit;
