-- الرنات القديمة اتنفّذت بوكيل غلط، والقرار إنها تفضل معلّمة مش تتشغّل تاني.
--
-- العلامة بتتحط من الدليل مش من التاريخ: صف الوكيل اللي اسمه عنوان برومت رقمه N ومفتاحه
-- `agent_{N-2}` هو وكيل مزحوم، وأي رن فيه مرحلة بالمفتاح ده اشتغل على برومت مش بتاعه. الرن
-- بيتعلّم `legacy_unreliable = true`، والشاشة تقدر تقول للمستخدم إن المخرجات دي تاريخ مش نتيجة.
--
-- الإصلاح نفسه في الكود (`lib/agents/keys.ts`) والبيانات في `0128` — الملف ده بيعلّم بس، ومش
-- بيغيّر أي مخرج ولا بيعيد تشغيل حاجة.

alter table public.runs add column if not exists legacy_unreliable boolean not null default false;

do $$
declare marked int;
begin
  with offset_keys as (
    select d.workspace_id, d.key
    from public.agent_definitions d
    join public.prompt_registry r
      on r.kind = 'agent' and r.version = 1 and r.title = d.name
    where d.key = 'agent_' || (r.number - 2)::text
  )
  update public.runs r
     set legacy_unreliable = true
   where exists (
     select 1 from public.run_stages s
     join offset_keys k on k.workspace_id = r.workspace_id and k.key = s.agent_key
     where s.run_id = r.id
   );
  get diagnostics marked = row_count;
  raise notice 'رنات اتعلّمت كتاريخ غير موثوق: %', marked;
end $$;
