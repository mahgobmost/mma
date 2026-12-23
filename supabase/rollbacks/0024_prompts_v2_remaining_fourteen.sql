-- Rollback for 0024: put the previous prompt back for these fourteen agents, and drop
-- the registry rows 0024 added. The new rows stay in the tables (history).

begin;
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_8' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_8'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_9' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_9'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_10' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_10'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_24' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_24'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_12' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_12'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_25' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_25'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_16' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_16'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_17' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_17'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_18' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_18'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_20' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_20'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_21' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_21'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_22' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_22'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_23' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_23'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_26' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_26'
  and v.version = (select min(v2.version) from agent_versions v2 where v2.agent_definition_id = d.id);

delete from prompt_registry
where kind = 'agent' and number in (10,11,12,14,18,19,20,22,23,24,25) and version = 2;

commit;
