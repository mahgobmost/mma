-- Rollback for 0014: remove the two added field definitions (68 fields again).
-- Any project values already written to these fields are deleted by the cascade.
delete from brand_brain_field_defs where (section_key, field_key) in (('strategy','do_dont'), ('messaging','voice_guardrails'));
