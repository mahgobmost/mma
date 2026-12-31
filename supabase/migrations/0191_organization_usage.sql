-- 0191 — the organization's money moved out of a row every member can read.
--
-- `organization_settings` is read by any member of the organization (`is_org_member`), and it carried
-- `monthly_token_budget` and `tokens_used` — the owner's allowance and what has been spent of it. That was
-- harmless only while an invited member was not an org member at all, which is the state `0190` ends. The
-- two numbers belong to the owner, in a row of their own.
--
-- Two things stay behind on purpose: `ai_model_deep`/`ai_model_cheap` and `templates` are what an editor
-- works with, and the recorded decision is that an editor reads the organization's settings.
--
-- A member still needs to know whether a call will be refused, so the remaining allowance is answered by one
-- function that returns the difference and nothing else: not the budget, not the spend.
begin;

create table if not exists public.organization_usage (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  monthly_token_budget bigint,
  tokens_used bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.organization_usage enable row level security;

-- Owner only, both ways. `org.manage` is the permission the owner holds and an editor does not.
drop policy if exists org_usage_owner on public.organization_usage;
create policy org_usage_owner on public.organization_usage
  for all
  using (public.has_permission(organization_id, 'org.manage'))
  with check (public.has_permission(organization_id, 'org.manage'));

/**
 * What is left of the month, and only that.
 *
 * `null` means «no ceiling» — an organization with no budget row, or one whose owner never set a budget —
 * and a caller reads that as «allowed», which is what the product did before the row existed. A member who
 * is not in the organization gets `null` too: nothing to learn from a function that answers about a
 * stranger.
 */
create or replace function public.organization_quota_left(p_org uuid)
returns bigint
language sql
stable
security definer
set search_path = public, pg_temp
as $fn$
  select case
           when p_org is null then null
           when not public.is_org_member(p_org) then null
           when u.monthly_token_budget is null then null
           else greatest(u.monthly_token_budget - coalesce(u.tokens_used, 0), 0)
         end
    from public.organization_usage u
   where u.organization_id = p_org;
$fn$;

comment on function public.organization_quota_left(uuid) is
  'الفاضل من حصة الشهر بس — مش الميزانية ولا المصروف. null = مفيش سقف أو المستخدم مش عضو.';

revoke all on function public.organization_quota_left(uuid) from public;
grant execute on function public.organization_quota_left(uuid) to authenticated;

-- ---------- what already exists ----------
insert into public.organization_usage (organization_id, monthly_token_budget, tokens_used, updated_at)
select s.organization_id, s.monthly_token_budget, coalesce(s.tokens_used, 0), now()
  from public.organization_settings s
on conflict (organization_id) do nothing;

-- A new organization starts with a usage row, so «no row» never means «no ceiling by accident».
create or replace function public.default_org_usage()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
begin
  insert into public.organization_usage (organization_id) values (new.id)
  on conflict (organization_id) do nothing;
  return new;
end;
$fn$;

drop trigger if exists organizations_default_usage on public.organizations;
create trigger organizations_default_usage
  after insert on public.organizations
  for each row execute function public.default_org_usage();

notify pgrst, 'reload schema';

commit;
