-- Rollback for 0071: the columns go; the enum value stays, because Postgres cannot remove one and
-- pretending otherwise would be a rollback that does not run.
begin;

alter table run_stages drop column if exists judge;
alter table run_stages drop column if exists tokens_out;
alter table run_stages drop column if exists tokens_in;
alter table run_stages drop column if exists last_error;

commit;
