-- `workspace_members` كانت لسه بتقرا عمود `team_role` اللي اتشال في 0125.
--
-- النتيجة: الدالة بترمي خطأ في وقت التنفيذ، والشاشة اللي بتقرا منها (`/team`) بتعرض «٠ عضو» — انحدار
-- كامل في شاشة الفريق. الدالة كانت كمان بترجّع نوعين للأدوار (`role` و`team_role`)، والقرار إن فيه
-- نظام أدوار واحد: `member_role` (owner · editor · viewer).
--
-- نوع الإرجاع بيتغيّر، فـ`create or replace` مش كفاية — لازم `drop` الأول (زي ما بيقول قاعدة
-- التغييرات: تغيير نوع الإرجاع = drop + create)، وإلا Postgres بيرفض بخطأ «cannot change return type».

drop function if exists public.workspace_members(uuid);

create function public.workspace_members(p_workspace uuid)
returns table (user_id uuid, email text, role member_role, joined_at timestamptz)
language sql security definer set search_path = public as $$
  select m.user_id, u.email::text, m.role, m.created_at
  from memberships m
  join auth.users u on u.id = m.user_id
  where m.workspace_id = p_workspace
    and m.deleted_at is null
    and exists (
      select 1 from memberships mine
      where mine.workspace_id = p_workspace and mine.user_id = auth.uid() and mine.deleted_at is null
    )
  order by m.created_at;
$$;

grant execute on function public.workspace_members(uuid) to authenticated, service_role;
