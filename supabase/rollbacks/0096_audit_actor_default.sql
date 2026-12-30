-- Undo 0096: the column goes back to having no default. Rows already written keep their actor.
alter table audit_log
  alter column actor_id drop default;
