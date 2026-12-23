-- Rollback for 0022: remove the twelve fields added for content, copy and lifecycle.
delete from brand_brain_field_defs
where (section_key, field_key) in (
  ('content','pillars'),('content','calendar'),('content','formats'),('content','frequency'),
  ('copy','ads'),('copy','captions'),('copy','scripts'),('copy','whatsapp'),
  ('lifecycle','flows'),('lifecycle','triggers'),('lifecycle','messages'),('lifecycle','goals')
);
