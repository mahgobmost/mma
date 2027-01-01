-- 0298 rollback: يشيل trigger التعلّم والدالة، وبعدين العمود. مفيش صف بيتشال ومفيش نص بيترجع —
-- النص الحالي هو اللي فضل، والعمود بس هو اللي بيروح.
begin;

drop trigger if exists agent_versions_mark_custom on public.agent_versions;
drop function if exists public.agent_versions_mark_custom();
drop function if exists public.correct_builtin_agent_text(uuid, text);

alter table public.agent_versions drop column if exists is_builtin_default;

commit;
