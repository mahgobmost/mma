-- رجوع 0128: المفاتيح اللي اتصحّحت بترجع بإزاحة ٢، بس للصفوف اللي المفتاح القديم لسه فاضي.
update public.agent_definitions d
   set key = 'agent_' || ((substring(d.key from 7)::int) - 2)::text,
       order_no = (substring(d.key from 7)::int) - 2,
       updated_at = now()
 where d.key ~ '^agent_[0-9]+$'
   and exists (
     select 1 from public.prompt_registry r
     where r.kind = 'agent' and r.version = 1 and r.title = d.name
       and d.key = 'agent_' || r.number::text
       and r.number >= 3
   )
   and not exists (
     select 1 from public.agent_definitions e
     where e.workspace_id = d.workspace_id
       and e.key = 'agent_' || ((substring(d.key from 7)::int) - 2)::text
   );

drop view if exists public.legacy_offset_stages;
