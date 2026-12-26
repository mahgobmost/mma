-- Which stages a playbook applies to.
--
-- Every active playbook currently reaches every stage. That is fine for three playbooks and wrong for
-- thirty: a media-buying playbook has no business inside a copy stage. An empty list means "every
-- stage", so every existing row keeps exactly the reach it has today and nothing changes on its own.
--
-- Additive and idempotent. Rollback: drop column.
begin;

alter table playbooks add column if not exists stage_keys text[] not null default '{}';

comment on column playbooks.stage_keys is
  'The agent keys this playbook applies to. Empty means every stage. Read only when PLAYBOOK_SCOPING=on.';

commit;
