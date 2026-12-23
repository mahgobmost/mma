-- Rollback for 0026: put the stage numbers inside the prompt texts back.
begin;

update agent_versions set source_text = replace(source_text, 'المرحلة 18', 'المرحلة 17') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 19', 'المرحلة 18') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 20', 'المرحلة 19') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 21', 'المرحلة 20') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 22', 'المرحلة 21') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 23', 'المرحلة 22') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 24', 'المرحلة 23') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 25', 'المرحلة 24') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 26', 'المرحلة 25') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 27', 'المرحلة 26') where is_active;

commit;
