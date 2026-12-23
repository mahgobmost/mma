-- 0026_stage_numbers_in_prompts — the stage numbers inside the prompt texts follow 0025.
--
-- Why: 0025 puts the offer at 17 and moves 17..26 to 18..27. Five active prompts name the
-- stage they read from in their own text ("المرحلة 17: الكوبي" and so on), so those numbers
-- move with the roster. The prompt text is otherwise untouched: this is the same prompt,
-- one number in it changed. Only active versions are edited; the inactive ones are history.
--
-- Rollback: supabase/rollbacks/0026_stage_numbers_in_prompts.sql

begin;

update agent_versions set source_text = replace(source_text, 'المرحلة 26', 'المرحلة 27') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 25', 'المرحلة 26') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 24', 'المرحلة 25') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 23', 'المرحلة 24') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 22', 'المرحلة 23') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 21', 'المرحلة 22') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 20', 'المرحلة 21') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 19', 'المرحلة 20') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 18', 'المرحلة 19') where is_active;
update agent_versions set source_text = replace(source_text, 'المرحلة 17', 'المرحلة 18') where is_active;

commit;
