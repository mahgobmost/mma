-- 0158 — updated_at و version بيتحدّثوا مع أي تعديل على العضوية.
-- version موجود من الأول ومابيتغيّرش، فأي كود بيستخدمه لكشف التعديل المتزامن مش شغال.
begin;

create or replace function public.touch_membership_row()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $fn$
begin
  new.updated_at := now();
  new.version := coalesce(old.version, 1) + 1;
  return new;
end
$fn$;

revoke execute on function public.touch_membership_row() from public, anon, authenticated;

drop trigger if exists touch_membership_row on public.memberships;
create trigger touch_membership_row
  before update on public.memberships
  for each row execute function public.touch_membership_row();

commit;
