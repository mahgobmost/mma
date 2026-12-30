-- A copy of every landing page body, taken at the moment it is replaced.
--
-- The reason is a mistake already made: a body was overwritten with a stub and there was no earlier copy
-- anywhere — no version table, and no backups on this plan — so the page could not be put back as it was.
-- With this table every write to `landing_pages` leaves the body it replaced behind, with who wrote it and
-- when, so the next time a page is lost it can be restored byte for byte instead of rebuilt from memory.
--
-- The copy is the OLD row: the state before the change. That is the one that has to survive a bad write.
-- On insert there is no OLD, so the new body is recorded as the first version.
--
-- The trigger is security definer so the copy is written even when the person editing has no rights on
-- this table; nobody writes here by hand, and the only policy is read for the workspace's members.
begin;

create table if not exists landing_page_versions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null,
  workspace_id uuid,
  body jsonb not null,
  headline text,
  written_by uuid,
  written_at timestamptz not null default now(),
  -- 'update' means this is the body that was replaced; 'insert' means it is the first body the page had.
  source text not null default 'update' check (source in ('insert', 'update'))
);

create index if not exists landing_page_versions_page_idx on landing_page_versions (page_id, written_at desc);
create index if not exists landing_page_versions_workspace_idx on landing_page_versions (workspace_id, written_at desc);

create or replace function record_landing_page_version() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into landing_page_versions (page_id, workspace_id, body, headline, written_by, source)
    values (new.id, new.workspace_id, coalesce(new.body, '{}'::jsonb), new.headline, auth.uid(), 'insert');
    return new;
  end if;
  insert into landing_page_versions (page_id, workspace_id, body, headline, written_by, source)
  values (old.id, old.workspace_id, coalesce(old.body, '{}'::jsonb), old.headline, auth.uid(), 'update');
  return new;
end;
$$;

drop trigger if exists landing_pages_versioned on landing_pages;
create trigger landing_pages_versioned
  after insert or update of body on landing_pages
  for each row execute function record_landing_page_version();

alter table landing_page_versions enable row level security;

drop policy if exists landing_page_versions_read on landing_page_versions;
create policy landing_page_versions_read on landing_page_versions for select to authenticated
  using (is_workspace_member(workspace_id));

-- No insert/update/delete policy on purpose: the trigger writes, people read. A version anybody could
-- rewrite is not a version.

commit;
