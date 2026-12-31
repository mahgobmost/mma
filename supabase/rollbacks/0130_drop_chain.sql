-- رجوع 0130: الجدول بيرجع بشكله اللي في 0037، والصفوف المؤرشفة بترجع لو فيه أرشيف.
create table if not exists public.chain_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  step text not null,
  body text not null,
  critique text,
  created_at timestamptz not null default now()
);

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema='public' and table_name='chain_runs_archive') then
    insert into public.chain_runs (id, workspace_id, organization_id, project_id, step, body, critique, created_at)
    select (row_data->>'id')::uuid, (row_data->>'workspace_id')::uuid, (row_data->>'organization_id')::uuid,
           (row_data->>'project_id')::uuid, row_data->>'step', row_data->>'body', row_data->>'critique',
           coalesce((row_data->>'created_at')::timestamptz, now())
    from public.chain_runs_archive
    on conflict (id) do nothing;
  end if;
end $$;

alter table public.chain_runs enable row level security;
