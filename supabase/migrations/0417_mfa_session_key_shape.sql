-- 0417: مفتاح الجلسة في القاعدة بنفس شكل الكود — `s:<session_id>`.
--
-- **العيب المقيس (مراجعة Muse على `e72bd44`):** `lib/mfa/server.ts` بيبني المفتاح `s:<session_id>`،
-- و`0408` بيكتب `session_id` خام في `mfa_sessions`. يعني أي جلسة عدّت التحقق من الراوت **مش بتُرى
-- موثّقة أبدًا** — الميزة موجودة على الورق وميتة على الحي.
--
-- **القاعدة:** الشكل واحد في مكان واحد، والاتنين بيتحرسوا: القاعدة بتكتب `'s:' || session_id`، والكود
-- بيبني `s:${id}`، وحارس `lib/mfa/the-session-key-is-one-shape.test.ts` بيفشل لو حد غيّر واحدة منهم.
--
-- **ليه تعديل موضعي مش إعادة كتابة:** جسم الدالة الحي هو المصدر (زي `0403`/`0414`). الملف ده بيقرا
-- التعريف بـ`pg_get_functiondef`، بيتأكد إن سطر الكتابة موجود **مرة واحدة بالظبط**، وبيستبدله. لو الجسم
-- اتغيّر، الملف بيفشل بصوت عالي ومابيلمسش حاجة.
--
-- Rollback: supabase/migrations/0417_mfa_session_key_shape.rollback.sql
do $do$
declare
  v_def  text;
  v_new  text;
  v_hits int;
  v_old  text := 'values (v_uid, left(v_sid, 200), now(), now() + make_interval(hours => v_hours))';
  v_want text := 'values (v_uid, left(''s:'' || v_sid, 200), now(), now() + make_interval(hours => v_hours))';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p
   where p.proname = 'mfa_mark_session' and p.pronamespace = 'public'::regnamespace
   order by length(p.prosrc) desc
   limit 1;

  if v_def is null then
    raise exception '0417: mfa_mark_session مش موجودة';
  end if;

  if position(v_want in v_def) > 0 then
    raise notice '0417: مطبّق بالفعل';
    return;
  end if;

  v_hits := (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old);
  if v_hits <> 1 then
    raise exception '0417: عدد مطابقات سطر الكتابة = % (المتوقع 1) — الجسم اتغيّر، راجع قبل التطبيق', v_hits;
  end if;

  v_new := replace(v_def, v_old, v_want);
  execute v_new;
end $do$;
