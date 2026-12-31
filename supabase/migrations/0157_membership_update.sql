-- 0157 — تغيير دور العضو: سياسة UPDATE للمالك + حماية الهوية وآخر مالك.
begin;

drop policy if exists mem_update on public.memberships;
create policy mem_update on public.memberships
  for update
  to authenticated
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));

create or replace function public.guard_membership_update()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $fn$
begin
  if new.workspace_id <> old.workspace_id or new.user_id <> old.user_id then
    raise exception 'membership_identity_is_immutable';
  end if;

  if old.role = 'owner'
     and (new.role <> 'owner' or new.deleted_at is not null)
     and (select count(*) from public.memberships
           where workspace_id = old.workspace_id and role = 'owner' and deleted_at is null) <= 1 then
    raise exception 'last_owner_cannot_be_removed';
  end if;

  return new;
end
$fn$;

revoke execute on function public.guard_membership_update() from public, anon, authenticated;

drop trigger if exists guard_membership_update on public.memberships;
create trigger guard_membership_update
  before update on public.memberships
  for each row execute function public.guard_membership_update();

commit;
