-- The report export: one JSON object, exactly what POST /api/report takes.
--
-- Run it in the SQL editor for the project, copy the single cell, post it to the endpoint,
-- save the HTML it returns, print the HTML to PDF. Nothing here writes: it is a read.
--
-- Since 0028 a finished stage also keeps its analysis and its recommendations, so the report
-- prints the whole stage and not just its summary. Rows written before 0028 keep NULL, and
-- the report names those stages in its numbers block instead of pretending it read them.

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
          'reasoning', so.reasoning,
          'recommendations', so.recommendations,
          'claims', coalesce(so.claims, '[]'::jsonb),
          'assumptions', coalesce(so.assumptions, '[]'::jsonb),
          'missing', coalesce(so.missing, '[]'::jsonb),
          'reason', so.next_action,
          'judged', coalesce((so.self_score->>'judged')::boolean, false),
          'selfScore', (so.self_score->>'self_reported')::numeric
        ) as stage
      from run_stages rs
      left join stage_outputs so on so.run_stage_id = rs.id
      where rs.run_id = r.id
    ) rows
  ),
  'brandBrain', (
    -- Every field the catalogue defines, not only the ones with a row: a field the owner
    -- never filled has no row, and its question is the whole point of listing it.
    select coalesce(json_agg(field order by section_key, order_no, field_key), '[]'::json)
    from (
      select d.section_key, d.order_no, d.field_key,
        json_build_object(
          'field', d.section_key || '.' || d.field_key,
          'value', b.value,
          'tag', coalesce(b.tag::text, 'MISSING'),
          'source', b.source,
          'missing_question', coalesce(b.missing_question, d.missing_question)
        ) as field
      from brand_brain_field_defs d
      left join brand_brain_fields b
        on b.project_id = p.id
       and b.section_key = d.section_key
       and b.field_key = d.field_key
       and b.item_key = 'default'
       and b.deleted_at is null
    ) fields
  )
)::text as report_json
from projects p
join runs r on r.project_id = p.id
where p.id = '940d00fc-b402-472e-a307-6e0e6e76e5c5'
  and r.deleted_at is null
order by r.created_at desc
limit 1;
