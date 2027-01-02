-- 0420: أعضاء المساحة يظهروا حتى لو حسابهم مش موجود في `auth.users`.
--
-- **العيب المقيس (٢ يناير):** المساحة فيها **٥ صفوف** في `memberships` (owner + ٤ viewers) والشاشة بتقول
-- **٣ عضو**. الاتنين الناقصين `user_id` بتاعهم مش موجود في `auth.users` — والسبب `join auth.users` في
-- `workspace_members`: ربط داخلي بيصفّر أي صف مالهوش مستخدم. يعني **صلاحية وصول قائمة على عضوين محدش
-- شايفهم ولا يقدر يشيلهم**.
--
-- **القاعدة:** كل صف في `memberships` (غير محذوف) بيظهر، واللي مالهوش بريد بيظهر بمعرّفه في الشاشة.
-- الإزالة موجودة أصلًا بالـ`user_id` (`deleted_at`)، فبمجرد ما يظهروا يبقى ممكن يتشالوا.
--
-- **ليه تعديل موضعي:** جسم الدالة الحي هو المصدر (زي `0403`/`0414`/`0417`). الملف بيقرا التعريف
-- بـ`pg_get_functiondef`، بيتأكد إن سطر الربط موجود **مرة واحدة بالظبط**، وبيحوّله لـ`left join`. لو الجسم
-- اتغيّر، بيفشل بصوت عالي ومابيلمسش حاجة.
--
-- Rollback: supabase/migrations/0420_workspace_members_include_deleted_users.rollback.sql
do $do$
declare
  v_def  text;
  v_new  text;
  v_hits int;
  v_old  text := 'join auth.users u on u.id = m.user_id';
  v_want text := 'left join auth.users u on u.id = m.user_id';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p
   where p.proname = 'workspace_members' and p.pronamespace = 'public'::regnamespace
   order by length(p.prosrc) desc
   limit 1;

  if v_def is null then
    raise exception '0420: workspace_members مش موجودة';
  end if;

  if position('left ' || v_old in v_def) > 0 then
    raise notice '0420: مطبّق بالفعل';
    return;
  end if;

  v_hits := (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old);
  if v_hits <> 1 then
    raise exception '0420: عدد مطابقات سطر الربط = % (المتوقع 1) — الجسم اتغيّر، راجع قبل التطبيق', v_hits;
  end if;

  v_new := replace(v_def, v_old, v_want);
  execute v_new;
end $do$;
