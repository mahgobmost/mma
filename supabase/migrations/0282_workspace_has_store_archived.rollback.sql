begin;
create or replace function public.workspace_has_store(p_ws uuid)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $function$
  select exists (
    select 1
      from public.landing_pages p
     where p.workspace_id = p_ws
       and nullif(btrim(p.body ->> 'slug'), '') is not null
  )
$function$;
revoke all on function public.workspace_has_store(uuid) from public, anon;
grant execute on function public.workspace_has_store(uuid) to authenticated, service_role;
commit;
