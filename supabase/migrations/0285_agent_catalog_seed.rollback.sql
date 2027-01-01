-- rollback لـ0285: يشيل الـtrigger والدوال والجداول، ويمسح الصفوف اللي الزرع كتبها
begin;

drop trigger if exists workspaces_seed_agents on public.workspaces;
drop function if exists public.seed_agents_on_workspace();
drop function if exists public.seed_builtin_agents(uuid);

-- الصفوف المزروعة: المساحات اللي كانت فاضية (كل صفوفها من الزرع) + 4 مفاتيح في QA
delete from public.agent_versions v
 using public.agent_definitions d
 where v.agent_definition_id = d.id
   and d.is_builtin
   and (d.workspace_id <> 'ab4ba0cf-be98-425e-b915-8445f8f750bf')
   and (d.workspace_id <> '64b98e7c-c877-4083-b2a0-166715424809'
        or d.key in ('agent_24','agent_25','agent_26','agent_27'));

delete from public.agent_definitions d
 where d.is_builtin
   and (d.workspace_id <> 'ab4ba0cf-be98-425e-b915-8445f8f750bf')
   and (d.workspace_id <> '64b98e7c-c877-4083-b2a0-166715424809'
        or d.key in ('agent_24','agent_25','agent_26','agent_27'));

drop table if exists public.agent_seed_failures;
drop table if exists public.agent_catalog;

commit;
