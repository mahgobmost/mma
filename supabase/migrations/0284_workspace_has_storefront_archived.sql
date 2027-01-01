-- 0284: workspace_has_storefront — استبعاد الصفحات المؤرشفة
-- قبل: أي صفحة ليها slug و options كائن (حتى المؤرشفة) كانت بتتحسب متجر منشور.
begin;

create or replace function public.workspace_has_storefront(p_ws uuid)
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
       and p.slug is not null
       and coalesce(jsonb_typeof(p.body -> 'options'), 'missing') = 'object'
  )
$function$;

revoke all on function public.workspace_has_storefront(uuid) from public, anon;
grant execute on function public.workspace_has_storefront(uuid) to authenticated, service_role;

commit;
