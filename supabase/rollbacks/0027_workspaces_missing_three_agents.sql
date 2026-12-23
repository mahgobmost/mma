-- Rollback for 0027: the two older workspaces go back to the chain they had (no Brand
-- Strategy, no Video Script, no Critic) and to their own stage numbers.
begin;

delete from agent_versions v using agent_definitions d
 where d.id = v.agent_definition_id
   and d.key in ('agent_24', 'agent_25', 'agent_26')
   and (d.workspace_id::text like '128a8cc6%' or d.workspace_id::text like 'ab4ba0cf%');

delete from agent_definitions d
 where d.key in ('agent_24', 'agent_25', 'agent_26')
   and (d.workspace_id::text like '128a8cc6%' or d.workspace_id::text like 'ab4ba0cf%');

update agent_definitions d
   set order_no = m.n, updated_at = now()
  from (values
    ('agent_8', 8), ('agent_9', 9), ('agent_10', 10), ('agent_11', 11), ('agent_12', 12),
    ('agent_13', 13), ('agent_14', 14), ('agent_15', 15), ('agent_16', 16), ('agent_27', 17),
    ('agent_17', 18), ('agent_18', 19), ('agent_19', 20), ('agent_20', 21), ('agent_21', 22),
    ('agent_22', 23), ('agent_23', 24)
  ) as m(key, n)
 where d.key = m.key
   and (d.workspace_id::text like '128a8cc6%' or d.workspace_id::text like 'ab4ba0cf%');

commit;
