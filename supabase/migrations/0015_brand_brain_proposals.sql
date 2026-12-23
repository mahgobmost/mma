-- 0015_brand_brain_proposals — the agent proposes, the account owner approves.
--
-- Why a table and not a direct write: a value an agent puts into the brand brain stops
-- being the user's own fact and becomes model-generated, whatever tag it carries. A tag
-- is not consent. So every value an agent finds lands here as `pending`, with who
-- proposed it and when, and only an owner's approval moves it into brand_brain_fields.
--
-- Rollback: supabase/rollbacks/0015_brand_brain_proposals.sql

-- ---------- who may approve ----------

create or replace function is_workspace_owner(p_workspace uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m
    where m.workspace_id = p_workspace
      and m.user_id = auth.uid()
      and m.role = 'owner'
      and m.deleted_at is null
  );
$$;

-- ---------- the proposals ----------

create table brand_brain_proposals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  run_id uuid references runs(id) on delete set null,
  run_stage_id uuid references run_stages(id) on delete set null,
  -- 'section.field', and it must exist in brand_brain_field_defs: an agent cannot invent
  -- a field name and quietly create a second source of truth.
  field text not null,
  value jsonb not null,
  tag claim_tag not null check (tag in ('FACT','INFERENCE','ASSUMPTION')),
  source text,
  -- for INFERENCE: what the inference is built on. "It is an inference" is not a basis.
  rationale text,
  status approval_status not null default 'pending',
  proposed_by text not null,
  proposed_at timestamptz not null default now(),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  created_by uuid references auth.users(id),
  constraint proposal_fact_needs_source
    check (tag <> 'FACT' or (source is not null and btrim(source) <> '')),
  constraint proposal_inference_needs_basis
    check (tag <> 'INFERENCE' or (rationale is not null and btrim(rationale) <> '')),
  constraint proposal_decision_is_complete check (
    (status = 'pending' and decided_by is null and decided_at is null)
    or (status <> 'pending' and decided_by is not null and decided_at is not null)
  )
);

create index brand_brain_proposals_project_idx
  on brand_brain_proposals (project_id, status, proposed_at desc);

-- One open proposal per field per project: two pending values for one field is a
-- question with two answers, and the reviewer would have to guess which one is current.
create unique index brand_brain_proposals_one_pending
  on brand_brain_proposals (project_id, field)
  where status = 'pending';

create trigger set_tenant_brand_brain_proposals
  before insert on brand_brain_proposals
  for each row execute function set_tenant_columns();

-- ---------- the field must be a real field ----------

create or replace function guard_proposal_field() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from brand_brain_field_defs d
    where d.section_key || '.' || d.field_key = new.field
  ) then
    raise exception 'unknown_brand_brain_field:%', new.field;
  end if;
  return new;
end $$;

create trigger brand_brain_proposals_field_guard
  before insert or update of field on brand_brain_proposals
  for each row execute function guard_proposal_field();

-- ---------- approval and rejection ----------

/**
 * Moves one pending proposal into the brand brain, atomically, and records who approved
 * it. Owner only. A second approval of the same proposal is refused rather than
 * silently overwriting the field a second time.
 *
 * The value lands through `bb_write`, the same function the brand-brain screen writes
 * with, so an approved proposal gets a version row, an audit entry and the existing
 * write guards. A second write path here would be a second truth: the screen would read
 * one row and the approval would write another.
 */
create or replace function approve_brand_brain_proposal(p_proposal uuid, p_note text default null)
returns brand_brain_fields
language plpgsql security definer set search_path = public as $$
declare
  p brand_brain_proposals;
  v_section text;
  v_field text;
  v_prev brand_brain_fields;
  v_row brand_brain_fields;
begin
  select * into p from brand_brain_proposals where id = p_proposal for update;
  if not found then raise exception 'proposal_not_found'; end if;
  if not is_workspace_owner(p.workspace_id) then raise exception 'not_workspace_owner'; end if;
  if p.status <> 'pending' then raise exception 'proposal_already_decided:%', p.status; end if;

  v_section := split_part(p.field, '.', 1);
  v_field := split_part(p.field, '.', 2);

  -- Promoting an INFERENCE or ASSUMPTION to FACT is a decision, and the write guard asks
  -- for an approved tag_promotion before it lets the value through. Approving this
  -- proposal IS that decision, so record it where the guard looks instead of bypassing
  -- the guard.
  select * into v_prev from brand_brain_fields
    where project_id = p.project_id
      and section_key = v_section
      and field_key = v_field
      and item_key = 'default';

  if v_prev.id is not null and v_prev.tag in ('INFERENCE', 'ASSUMPTION') and p.tag = 'FACT' then
    insert into approvals (workspace_id, project_id, type, status, payload, note, decided_by, decided_at, created_by)
    values (p.workspace_id, p.project_id, 'tag_promotion', 'approved',
            jsonb_build_object('field', v_section || '.' || v_field || '.default', 'proposal_id', p.id),
            p_note, auth.uid(), now(), auth.uid());
  end if;

  v_row := bb_write(
    p.project_id, v_section, v_field, 'default',
    p.value, p.tag, p.source,
    (case p.tag when 'FACT' then 'high' when 'INFERENCE' then 'medium' else 'low' end)::confidence_level,
    'اعتماد مقترح وكيل' || coalesce(': ' || p_note, ''),
    'agent'
  );

  update brand_brain_proposals
     set status = 'approved',
         decided_by = auth.uid(),
         decided_at = now(),
         decision_note = p_note
   where id = p_proposal;

  return v_row;
end $$;

/** Rejects a proposal. Nothing is written to the brand brain. Owner only. */
create or replace function reject_brand_brain_proposal(p_proposal uuid, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare p brand_brain_proposals;
begin
  select * into p from brand_brain_proposals where id = p_proposal for update;
  if not found then raise exception 'proposal_not_found'; end if;
  if not is_workspace_owner(p.workspace_id) then raise exception 'not_workspace_owner'; end if;
  if p.status <> 'pending' then raise exception 'proposal_already_decided:%', p.status; end if;

  update brand_brain_proposals
     set status = 'rejected',
         decided_by = auth.uid(),
         decided_at = now(),
         decision_note = p_note
   where id = p_proposal;
end $$;

-- ---------- access ----------

alter table brand_brain_proposals enable row level security;

create policy bbp_read on brand_brain_proposals for select
  using (is_workspace_member(workspace_id));

-- An editor may file a proposal, but only as `pending` and with no decision attached:
-- the decision columns are the owner's, and setting them at insert time would be an
-- approval without an approver.
create policy bbp_insert on brand_brain_proposals for insert
  with check (
    is_workspace_editor(workspace_id)
    and status = 'pending'
    and decided_by is null
    and decided_at is null
  );

create policy bbp_owner_update on brand_brain_proposals for update
  using (is_workspace_owner(workspace_id))
  with check (is_workspace_owner(workspace_id));

create policy bbp_owner_delete on brand_brain_proposals for delete
  using (is_workspace_owner(workspace_id));

grant select, insert, update, delete on brand_brain_proposals to authenticated;
grant all on brand_brain_proposals to service_role;
