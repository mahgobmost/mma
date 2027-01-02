-- 0415 (رجوع) — السياسة تتشال، والعمود يتشال **بس لو فاضي**.
begin;

drop policy if exists error_events_read_own on public.error_events;

do $do$
declare
  filled int;
begin
  select count(*) into filled from public.error_events where user_ref is not null;
  if filled > 0 then
    raise exception 'rollback_refused: 0415 — فيه % صف فيه user_ref؛ الرجوع بيمسح بيانات. امسح القيم الأول لو ده مقصود.', filled;
  end if;
  alter table public.error_events drop column if exists user_ref;
end $do$;

commit;
