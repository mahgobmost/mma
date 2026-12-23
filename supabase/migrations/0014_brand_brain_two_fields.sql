-- 0014_brand_brain_two_fields — 68 -> 70 fields.
--
-- Two additions only, and why the other proposals were refused:
--   messaging.voice_guardrails — enforceable rules (banned words, sentence length,
--     formality, humour policy, claims policy). messaging.tone is a description, not a
--     rule, so this is not a duplicate.
--   strategy.do_dont — do / don't rules, no existing field carries them.
--   Refused: brand pyramid and brand key (frameworks whose outputs land in the existing
--     strategy.values / personality / archetype fields — storing them again would create
--     a second source of truth), and tone_by_channel (derived at generation time from
--     messaging.tone plus the channel list).
--
-- Rollback: supabase/rollbacks/0014_brand_brain_two_fields.sql

insert into brand_brain_field_defs (section_key,field_key,label,field_type,missing_question,columns,order_no) values
  ('strategy','do_dont','اعمل / متتعملش','longtext','إيه الحاجات اللي البراند بيعملها دايمًا والحاجات اللي ممنوعة تمامًا؟',null,9)
on conflict (section_key,field_key) do update set label=excluded.label, field_type=excluded.field_type, missing_question=excluded.missing_question, columns=excluded.columns, order_no=excluded.order_no;

insert into brand_brain_field_defs (section_key,field_key,label,field_type,missing_question,columns,order_no) values
  ('messaging','voice_guardrails','قواعد الصوت القابلة للتنفيذ','longtext','إيه القواعد اللي المحرر يلتزم بيها؟ (كلمات ممنوعة · طول الجملة · رسمي/عامي · سياسة الدعاوى)',null,8)
on conflict (section_key,field_key) do update set label=excluded.label, field_type=excluded.field_type, missing_question=excluded.missing_question, columns=excluded.columns, order_no=excluded.order_no;
