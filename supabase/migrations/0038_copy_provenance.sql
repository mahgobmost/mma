-- 0038_copy_provenance — every copy records what it was written from.
--
-- Additive only: three nullable text columns on copy_drafts. The owner's rule is that the variety
-- comes from the skills corpus, so a copy must be able to say which framework, angle and hook it
-- used — otherwise the next batch cannot avoid repeating it and nobody can learn from it.
begin;

alter table copy_drafts add column if not exists framework text;
alter table copy_drafts add column if not exists angle text;
alter table copy_drafts add column if not exists hook_type text;

commit;
