-- Versions of a stage's ad output, edited by hand in the studio editor.
--
-- The merchant asked to edit what the system writes — the hook, the script, the copy — in the same
-- editor as the page, keep each save as its own version (v1, v2), and start a new version from any
-- older one. `run_stages.output` stays untouched: it is what the stage produced, and a run's own
-- record must not change because someone rewrote a line of copy afterwards. This table is the edit
-- history that sits beside it, and reading a version back never needs the run to re-execute.
create table stage_output_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  run_id uuid references runs(id) on delete cascade,
  run_stage_id uuid references run_stages(id) on delete set null,
  stage_no int not null check (stage_no between 1 and 30),
  -- What part of the stage is being edited. `output` is the whole stage output, `hook`/`script`/`copy`
  -- are the ad pieces the merchant edits on their own.
  kind text not null default 'output' check (kind in ('output', 'hook', 'script', 'copy')),
  version_no int not null check (version_no >= 1),
  body text not null,
  -- The version this one was started from, so a chain of copies stays readable.
  source_version_id uuid references stage_output_versions(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, stage_no, kind, version_no)
);

create index stage_output_versions_project_idx on stage_output_versions (project_id, stage_no, kind, version_no desc);
create index stage_output_versions_run_idx on stage_output_versions (run_id);

alter table stage_output_versions enable row level security;

create policy sov_all on stage_output_versions for all
  using (is_workspace_member(workspace_id)) with check (is_workspace_editor(workspace_id));

grant select, insert, update, delete on stage_output_versions to authenticated;
grant all on stage_output_versions to service_role;
