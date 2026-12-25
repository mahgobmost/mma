-- Rollback for 0031. Drops only what 0031 created.
begin;
drop policy if exists ceo_memory_update on ceo_memory;
drop policy if exists ceo_memory_write on ceo_memory;
drop policy if exists ceo_memory_select on ceo_memory;
drop policy if exists playbooks_update on playbooks;
drop policy if exists playbooks_write on playbooks;
drop policy if exists playbooks_select on playbooks;
drop table if exists ceo_memory;
drop table if exists playbooks;
commit;
