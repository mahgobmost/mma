-- 0283: workspace_has_published_store — استبعاد الصفحات المؤرشفة
-- قبل: أي صفحة فيها body.html غير فاضي (حتى المؤرشفة) كانت بتتحسب "متجر منشور".
begin;

create or replace function public.workspace_has_published_store(p_ws uuid)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $function$
  select exists (
    select 1
      from public.landing_pages p
     where p.workspace_id = p_ws
       and p.archived_at is null
       and nullif(btrim(p.body ->> 'html'), '') is not null
  )
$function$;

revoke all on function public.workspace_has_published_store(uuid) from public, anon;
grant execute on function public.workspace_has_published_store(uuid) to authenticated, service_role;

commit;
