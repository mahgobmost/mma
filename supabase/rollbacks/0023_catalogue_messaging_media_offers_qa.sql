-- Rollback for 0023: remove the eleven fields added for messaging, media, offers and qa,
-- then the two sections that 0023 created.
delete from brand_brain_field_defs
where (section_key, field_key) in (
  ('messaging','channel_matrix'),('messaging','journey_messages'),('messaging','objection_responses'),
  ('media','campaign_blueprint'),('media','budget_plan'),('media','testing_roadmap'),('media','kill_rules'),
  ('offers','page_copy'),('offers','objection_handling'),
  ('qa','consistency_findings'),('qa','compliance_findings')
);

delete from brand_brain_sections where key in ('media','qa');
