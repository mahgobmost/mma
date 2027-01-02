-- 0420 (رجوع) — الربط الداخلي زي `0134` (الأعضاء بلا حساب يختفوا من الشاشة تاني).
do $do$
declare
  v_def  text;
  v_hits int;
  v_new  text := 'left join auth.users u on u.id = m.user_id';
  v_old  text := 'join auth.users u on u.id = m.user_id';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p
   where p.proname = 'workspace_members' and p.pronamespace = 'public'::regnamespace
   order by length(p.prosrc) desc
   limit 1;

  if v_def is null then
    raise exception '0420 rollback: workspace_members مش موجودة';
  end if;

  v_hits := (length(v_def) - length(replace(v_def, v_new, ''))) / length(v_new);
  if v_hits = 0 then
    raise notice '0420 rollback: الربط الخارجي مش موجود — مفيش حاجة تترجع';
    return;
  end if;
  if v_hits <> 1 then
    raise exception '0420 rollback: عدد مطابقات سطر الربط = % (المتوقع 1)', v_hits;
  end if;

  execute replace(v_def, v_new, v_old);
end $do$;
