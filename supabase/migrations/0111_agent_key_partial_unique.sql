-- A removed agent must not hold its key forever.
--
-- `agent_definitions` carried `unique (workspace_id, key)`. The cleanup soft-deleted the test rows, so
-- their keys stayed taken: when the roster was seeded again with `agent_${n}`, every insert collided with
-- a row nobody can see. The run could not start at all — «duplicate key value violates unique constraint
-- agent_definitions_workspace_id_key_key».
--
-- The rule that was meant: a live agent's key is unique in its workspace. A deleted row is history, and
-- history may repeat a name. A partial unique index says exactly that.
begin;

alter table agent_definitions drop constraint if exists agent_definitions_workspace_id_key_key;

create unique index if not exists agent_definitions_ws_key_live
  on agent_definitions (workspace_id, key)
  where deleted_at is null;

commit;
