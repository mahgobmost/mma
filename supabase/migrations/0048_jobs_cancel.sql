-- Who stopped a job, and when.
--
-- The queue could already be marked canceled, but nothing recorded the hand that did it. A row that
-- says "canceled" with no name and no time is a hole in the audit trail: the spec asks for deletion
-- and decision to be traceable, and a canceled job is a decision.
begin;

alter table jobs add column if not exists canceled_at timestamptz;
alter table jobs add column if not exists canceled_by uuid;

create index if not exists jobs_canceled_idx on jobs (workspace_id, canceled_at desc) where canceled_at is not null;

commit;
