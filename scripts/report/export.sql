-- The report export: one JSON object, exactly what POST /api/report takes.
--
-- Run it in the SQL editor for the project, copy the single cell, post it to the endpoint,
-- save the HTML it returns, print the HTML to PDF. Nothing here writes: it is a read.
--
-- `reasoning` and `recommendations` are null because stage_outputs does not store them yet —
-- today a finished stage keeps its summary, its claims, its assumptions and its missing
-- items, and the report says so in its own numbers block. When 0028 lands, replace the two
-- nulls with so.reasoning and so.recommendations.

select json_build_object(
  'project', json_build_object('name', p.product_name, 'country', p.country),
  'run', json_build_object('id', r.id, 'status', r.status, 'started_at', r.started_at),
  'stages', (
    select coalesce(json_agg(stage order by stage_no), '[]'::json)
    from (
      select
        rs.stage_no,
        json_build_object(
          'stage_no', rs.stage_no,
          'agent_key', rs.agent_key,
          'status', rs.status::text,
          'score', rs.score,
          'body', so.body,
          'reasoning', null,
          'recommendations', null,
          'claims', coalesce(so.claims, '[]'::jsonb),
          'assumptions', coalesce(so.assumptions, '[]'::jsonb),
          'missing', coalesce(so.missing, '[]'::jsonb)
        ) as stage
      from run_stages rs
      left join stage_outputs so on so.run_stage_id = rs.id
      where rs.run_id = r.id
    ) rows
  ),
  'brandBrain', (
    select coalesce(json_agg(field order by section_key, field_key), '[]'::json)
    from (
      select
        b.section_key,
        b.field_key,
        json_build_object(
          'field', b.section_key || '.' || b.field_key,
          'value', b.value,
          'tag', b.tag::text,
          'source', b.source,
          'missing_question', b.missing_question
        ) as field
      from brand_brain_fields b
      where b.project_id = p.id and b.deleted_at is null
    ) fields
  )
)::text as report_json
from projects p
join runs r on r.project_id = p.id
where p.id = '940d00fc-b402-472e-a307-6e0e6e76e5c5'
  and r.deleted_at is null
order by r.created_at desc
limit 1;
