-- rollback 0308 — الاقتراحات تتحذف والـFACT ترجع، والـtrigger يختفي
begin;

drop trigger if exists brand_brain_agent_write_needs_proposal on public.brand_brain_fields;
drop function if exists public.brand_brain_agent_write_needs_proposal();

-- الـFACT ترجع الأول (والاقتراحات لسه موجودة، فهي اللي بتعرّف الصفوف)
update public.brand_brain_fields f
   set tag = 'FACT'
 where f.author = 'agent'
   and f.tag    = 'INFERENCE'
   and exists (
     select 1 from public.brand_brain_proposals p
      where p.workspace_id = f.workspace_id
        and p.project_id   = f.project_id
        and p.field        = f.section_key || '.' || f.field_key
        and p.value        is not distinct from f.value
        and p.status       = 'pending'
        and p.proposed_by  = 'agent'
        and p.rationale like 'تحويل كتابة وكيل v% (تدقيق 2027-01-01)%'
   );

delete from public.brand_brain_proposals p
 where p.status      = 'pending'
   and p.proposed_by = 'agent'
   and p.rationale like 'تحويل كتابة وكيل v% (تدقيق 2027-01-01)%';

commit;
