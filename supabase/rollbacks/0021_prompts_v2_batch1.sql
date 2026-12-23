-- Rollback for 0021: put the v1 prompt back for these five agents.
-- The v2 rows stay in the tables (history), only the active flag moves back.

update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_11' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_11'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_13' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_13'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_14' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_14'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_15' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_15'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_19' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_19'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
