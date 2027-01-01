-- 0293 rollback: كل وكيل بيرجع للنسخة اللي قبله، والنسخ الجديدة بتتقفل (مش بتتمسح).
begin;
update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_11' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_11'
  and v.version = (select max(version) from agent_versions inner_v where inner_v.agent_definition_id = d.id) - 1;

update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_12' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_12'
  and v.version = (select max(version) from agent_versions inner_v where inner_v.agent_definition_id = d.id) - 1;

update agent_versions v set is_active = false
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_15' and v.is_active;

update agent_versions v set is_active = true
from agent_definitions d
where d.id = v.agent_definition_id and d.key = 'agent_15'
  and v.version = (select max(version) from agent_versions inner_v where inner_v.agent_definition_id = d.id) - 1;

commit;
