-- 0285: كتالوج الوكلاء المستقل + seed_builtin_agents + trigger على إنشاء مساحة + تعبئة الموجود
-- السبب: الزرع القديم (0009/0010) عمّر أول مساحة وقت المايغريشن بس، فـ17 من 19 مساحة عندها صفر وكلاء.

begin;

-- ١) الكتالوج: مصدر واحد، مستقل عن أي مساحة
create table if not exists public.agent_catalog (
  key        text primary key,
  rank       integer not null,
  def        jsonb   not null,
  ver        jsonb   not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.agent_catalog enable row level security;
revoke all on table public.agent_catalog from public, anon, authenticated;

-- نسخ الـ20 تعريف من المساحة الحقيقية + البرومبت النشط بتاع كل واحد
insert into public.agent_catalog (key, rank, def, ver)
select d.key,
       row_number() over (order by d.order_no, d.key),
       to_jsonb(d) - 'id' - 'workspace_id' - 'organization_id' - 'created_by' - 'created_at' - 'updated_at' - 'order_no',
       to_jsonb(v) - 'id' - 'workspace_id' - 'organization_id' - 'agent_definition_id' - 'created_by' - 'created_at' - 'version'
from public.agent_definitions d
join public.agent_versions v on v.agent_definition_id = d.id and v.is_active
where d.workspace_id = 'ab4ba0cf-be98-425e-b915-8445f8f750bf'
  and d.deleted_at is null
on conflict (key) do nothing;

-- ٢) سجل فشل الزرع (استثناء واحد متسجل، مش صمت)
create table if not exists public.agent_seed_failures (
  id           bigserial primary key,
  workspace_id uuid not null,
  err          text not null,
  created_at   timestamptz not null default now()
);
alter table public.agent_seed_failures enable row level security;
revoke all on table public.agent_seed_failures from public, anon, authenticated;

-- ٣) الدالة: idempotent، بتزرع التعريف والنسخة النشطة
create or replace function public.seed_builtin_agents(p_workspace uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_org   uuid;
  c       record;
  v_def   uuid;
  v_next  integer;
  n_defs  integer := 0;
  n_vers  integer := 0;
begin
  select organization_id into v_org from public.workspaces where id = p_workspace;
  if v_org is null then
    return jsonb_build_object('ok', false, 'code', 'workspace_not_found');
  end if;

  select coalesce(max(order_no), 0) into v_next
    from public.agent_definitions
   where workspace_id = p_workspace and deleted_at is null;

  for c in select * from public.agent_catalog order by rank loop
    v_def := null;

    insert into public.agent_definitions
      (workspace_id, organization_id, key, name, order_no, is_builtin, category, shared)
    select p_workspace,
           v_org,
           c.key,
           c.def ->> 'name',
           v_next + 1,
           true,
           c.def ->> 'category',
           coalesce((c.def ->> 'shared')::boolean, false)
    where not exists (
      select 1 from public.agent_definitions d
       where d.workspace_id = p_workspace
         and d.key = c.key
         and d.deleted_at is null
    )
    on conflict (workspace_id, key) where deleted_at is null do nothing
    returning id into v_def;

    if v_def is null then
      continue;
    end if;

    v_next := v_next + 1;

    insert into public.agent_versions
    select (jsonb_populate_record(null::public.agent_versions,
             c.ver || jsonb_build_object(
               'id',                  gen_random_uuid(),
               'workspace_id',        p_workspace,
               'organization_id',     v_org,
               'agent_definition_id', v_def,
               'version',             1,
               'is_active',           true,
               'created_by',          null,
               'created_at',          now()
             ))).*;

    n_defs := n_defs + 1;
    n_vers := n_vers + 1;
  end loop;

  return jsonb_build_object('ok', true, 'definitions', n_defs, 'versions', n_vers);
end
$function$;

revoke all on function public.seed_builtin_agents(uuid) from public, anon, authenticated;
grant execute on function public.seed_builtin_agents(uuid) to service_role;

-- ٤) الـtrigger: أي مساحة جديدة تاخد الكتالوج أوتوماتيك، والفشل بيتسجل ومش بيعطّل الإنشاء
create or replace function public.seed_agents_on_workspace()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  begin
    perform public.seed_builtin_agents(new.id);
  exception when others then
    insert into public.agent_seed_failures (workspace_id, err) values (new.id, sqlerrm);
  end;
  return new;
end
$function$;

revoke all on function public.seed_agents_on_workspace() from public, anon, authenticated;

drop trigger if exists workspaces_seed_agents on public.workspaces;
create trigger workspaces_seed_agents
after insert on public.workspaces
for each row execute function public.seed_agents_on_workspace();

-- ٥) تعبئة الموجود: كل المساحات ما عدا الحقيقية (ab4ba0cf عندها 20 خلاص)
do $$
declare
  r record;
  n integer := 0;
  res jsonb;
  d_total integer := 0;
  v_total integer := 0;
begin
  for r in select id from public.workspaces
            where id <> 'ab4ba0cf-be98-425e-b915-8445f8f750bf'
            order by created_at
  loop
    res := public.seed_builtin_agents(r.id);
    n := n + 1;
    d_total := d_total + coalesce((res->>'definitions')::int, 0);
    v_total := v_total + coalesce((res->>'versions')::int, 0);
  end loop;
  raise notice 'seeded workspaces=%, definitions=%, versions=%', n, d_total, v_total;
end $$;

commit;
