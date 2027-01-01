-- 0288: brain_suggestions — تخزين اقتراحات البراند برين عشان تتراجع بعد الـreload
begin;

create table if not exists public.brain_suggestions (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null,
  organization_id uuid not null,
  project_id      uuid not null,
  run_id          uuid null,
  run_stage_id    uuid null,
  agent_key       text null,
  field_key       text not null,
  field_label_ar  text null,
  current_value   text null,
  suggested_value text not null,
  tag             text not null,
  confidence      numeric(5,2) null,
  source_note     text null,
  status          text not null default 'pending',
  decided_by      uuid null,
  decided_at      timestamptz null,
  created_at      timestamptz not null default now()
);

alter table public.brain_suggestions
  add constraint brain_suggestions_run_stage_field_key unique (run_stage_id, field_key),
  add constraint brain_suggestions_status_check check (status in ('pending','accepted','rejected')),
  add constraint brain_suggestions_tag_check check (tag in ('fact','inference','assumption','missing')),
  add constraint brain_suggestions_workspace_fk foreign key (workspace_id) references public.workspaces(id) on delete cascade,
  add constraint brain_suggestions_project_fk foreign key (project_id) references public.projects(id) on delete cascade,
  add constraint brain_suggestions_run_stage_fk foreign key (run_stage_id) references public.run_stages(id) on delete cascade;

create index if not exists brain_suggestions_ws_status_idx
  on public.brain_suggestions (workspace_id, status, created_at desc);
create index if not exists brain_suggestions_run_stage_idx
  on public.brain_suggestions (run_stage_id);

alter table public.brain_suggestions enable row level security;
revoke all on table public.brain_suggestions from public, anon;
grant select, insert, update, delete on table public.brain_suggestions to authenticated, service_role;

drop policy if exists brain_suggestions_read on public.brain_suggestions;
create policy brain_suggestions_read on public.brain_suggestions
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists brain_suggestions_write on public.brain_suggestions;
create policy brain_suggestions_write on public.brain_suggestions
  for all to authenticated
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

-- ملاحظة: مفيش trigger هنا. `set_tenant_columns()` بتكتب في `new.created_by`،
-- والجدول ده مفيهوش العمود ده، فكان بيرمي «record new has no field created_by».
-- الـorganization_id بييجي من التطبيق زي ما هو في العقد.
drop trigger if exists set_tenant_brain_suggestions on public.brain_suggestions;

commit;
