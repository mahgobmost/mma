-- 0006_write_guards — server-side truth rules for Brand Brain writes.
-- The UI checks these too, but a rule that only lives in the client is not a rule.
create or replace function bb_write(
  p_project uuid, p_section text, p_field text, p_item text,
  p_value jsonb, p_tag claim_tag, p_source text, p_confidence confidence_level,
  p_reason text, p_author text
) returns brand_brain_fields
language plpgsql security definer set search_path = public as $$
declare
  v_ws uuid; v_org uuid; v_prev brand_brain_fields; v_version int; v_diff jsonb; v_row brand_brain_fields;
begin
  select workspace_id, organization_id into v_ws, v_org from projects where id = p_project and deleted_at is null;
  if v_ws is null then raise exception 'project_not_found'; end if;
  if not is_workspace_editor(v_ws) then raise exception 'not_authorized'; end if;
  if not has_permission(v_org, 'brand_brain.write') then raise exception 'missing_permission:brand_brain.write'; end if;

  if p_tag = 'FACT' and coalesce(btrim(p_source), '') = '' then
    raise exception 'fact_requires_source';
  end if;
  if p_tag <> 'MISSING' and (p_value is null or p_value = 'null'::jsonb or p_value = '""'::jsonb) then
    raise exception 'value_required';
  end if;
  if p_tag = 'MISSING' and p_value is not null and p_value <> 'null'::jsonb then
    raise exception 'missing_must_be_empty';
  end if;

  select * into v_prev from brand_brain_fields
    where project_id = p_project and section_key = p_section and field_key = p_field and item_key = p_item;

  if v_prev.id is not null and v_prev.tag in ('INFERENCE','ASSUMPTION') and p_tag = 'FACT' then
    if not exists (select 1 from approvals a where a.project_id = p_project and a.type = 'tag_promotion'
      and a.status = 'approved' and a.payload->>'field' = p_section || '.' || p_field || '.' || p_item) then
      raise exception 'tag_promotion_requires_approval';
    end if;
  end if;

  select coalesce(max(version),0) + 1 into v_version from brand_brain_versions where project_id = p_project;
  v_diff := jsonb_build_object(
    'before', case when v_prev.id is null then null else jsonb_build_object('value',v_prev.value,'tag',v_prev.tag,'source',v_prev.source,'confidence',v_prev.confidence) end,
    'after', jsonb_build_object('value',p_value,'tag',p_tag,'source',p_source,'confidence',p_confidence)
  );

  insert into brand_brain_versions (workspace_id, organization_id, project_id, version, section_key, field_key, item_key, value, tag, source, confidence, diff, reason, author, created_by)
  values (v_ws, v_org, p_project, v_version, p_section, p_field, p_item, p_value, p_tag, p_source, p_confidence, v_diff, p_reason, p_author, auth.uid());

  insert into brand_brain_fields (workspace_id, organization_id, project_id, section_key, field_key, item_key, value, tag, source, confidence, author, version, created_by)
  values (v_ws, v_org, p_project, p_section, p_field, p_item, p_value, p_tag, p_source, p_confidence, p_author, v_version, auth.uid())
  on conflict (project_id, section_key, field_key, item_key) do update
    set value = excluded.value, tag = excluded.tag, source = excluded.source, confidence = excluded.confidence,
        author = excluded.author, version = excluded.version, updated_at = now()
  returning * into v_row;

  insert into audit_log (workspace_id, organization_id, actor_id, action, entity, entity_id, before, after)
  values (v_ws, v_org, auth.uid(), 'brand_brain.write', 'brand_brain_fields', v_row.id::text,
          case when v_prev.id is null then null else to_jsonb(v_prev) end, to_jsonb(v_row));
  return v_row;
end $$;
