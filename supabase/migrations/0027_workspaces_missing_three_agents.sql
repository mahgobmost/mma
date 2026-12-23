-- 0027_workspaces_missing_three_agents — every workspace runs the same roster.
--
-- Why: 0016 renumbered and added the three agents for ONE workspace (the first membership
-- it found). Two older workspaces never got them, so they run a chain with no Brand
-- Strategy (11), no Video Script (16) and no Critic (27), and their stage numbers are one
-- behind from 17 up. This puts every workspace on the same roster: the three agents are
-- created where they are missing, their prompt is copied from a workspace that has it, and
-- every stage number is set to the roster's own.
--
-- Rollback: supabase/rollbacks/0027_workspaces_missing_three_agents.sql

begin;

-- ---------- the three agents, in every workspace that lacks them ----------

insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
select w.workspace_id, w.organization_id, x.key, x.name, x.order_no, true
from (select distinct workspace_id, organization_id from agent_definitions) w
cross join (values
  ('agent_24', 'Brand Strategy Agent', 11),
  ('agent_25', 'Video Script Agent', 16),
  ('agent_26', 'Consistency Critic', 27)
) as x(key, name, order_no)
where not exists (
  select 1 from agent_definitions d where d.workspace_id = w.workspace_id and d.key = x.key
);

-- Their prompt comes from the workspace that already has it: one source, no second text.
insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, source_text, is_active)
select d.workspace_id, d.organization_id, d.id, 1, src.source_text, true
from agent_definitions d
join lateral (
  select v.source_text
  from agent_definitions d2
  join agent_versions v on v.agent_definition_id = d2.id
  where d2.key = d.key and v.is_active
  limit 1
) src on true
where d.key in ('agent_24', 'agent_25', 'agent_26')
  and not exists (select 1 from agent_versions v where v.agent_definition_id = d.id);

-- ---------- one roster, one numbering ----------

update agent_definitions d
   set order_no = m.n, updated_at = now()
  from (values
    ('agent_8', 8), ('agent_9', 9), ('agent_10', 10), ('agent_24', 11), ('agent_11', 12),
    ('agent_12', 13), ('agent_13', 14), ('agent_14', 15), ('agent_25', 16), ('agent_27', 17),
    ('agent_15', 18), ('agent_16', 19), ('agent_17', 20), ('agent_18', 21), ('agent_19', 22),
    ('agent_20', 23), ('agent_21', 24), ('agent_22', 25), ('agent_23', 26), ('agent_26', 27)
  ) as m(key, n)
 where d.key = m.key and d.order_no <> m.n;

commit;
