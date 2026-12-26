-- A custom agent has a category and a share flag.
--
-- The spec's custom-agents section lists Category and Share beside Name, Owner, Version and Prompt.
-- Both are additive and nullable-safe: every existing row keeps working with no category (grouped as
-- "other") and not shared.
begin;

alter table agent_definitions add column if not exists category text;
alter table agent_definitions add column if not exists shared boolean not null default false;

create index if not exists agent_definitions_category_idx on agent_definitions (workspace_id, category) where deleted_at is null;

commit;
