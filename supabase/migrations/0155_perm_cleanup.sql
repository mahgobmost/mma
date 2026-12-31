-- 0155 — تنضيف الصلاحيات: منحة بلا سياسة، سياسات على {public}، وقراءة anon مفتوحة على store_upsells.
begin;

-- 1) anon كان عنده UPDATE على store_carts بلا أي سياسة UPDATE (اتشالت في 0126) — منحة بلا معنى.
revoke update on public.store_carts from anon;

-- 2) ثلاث سياسات كانت على {public} (يعني anon كمان) وهي أصلًا بتفحص إذن جوه مؤسسة.
alter policy org_update          on public.organizations   to authenticated;
alter policy org_members_write   on public.org_members     to authenticated;
alter policy org_flags_write     on public.organization_flags to authenticated;

-- 3) ربط المنتجات: الزائر يقرا ربط متجر منشور بس، مش كل المساحات.
create or replace function public.workspace_has_published_store(p_ws uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $fn$
  select exists (
    select 1 from public.landing_pages p
     where p.workspace_id = p_ws
       and nullif(btrim(p.body->>'html'), '') is not null
  )
$fn$;

grant execute on function public.workspace_has_published_store(uuid) to anon, authenticated;

drop policy if exists store_upsells_public_read on public.store_upsells;
create policy store_upsells_public_read on public.store_upsells
  for select to anon
  using (public.workspace_has_published_store(workspace_id));

commit;
