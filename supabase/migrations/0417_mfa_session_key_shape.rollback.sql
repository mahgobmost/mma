-- 0417 (رجوع) — الكتابة بالمفتاح الخام زي `0408`.
--
-- الرجوع بيرجّع السلوك المكسور (الجلسة الموثّقة مش بتُرى)، فهو للطوارئ بس. الصفوف اللي اتكتبت بالمفتاح
-- الجديد بتفضل مكانها: مفتاح مختلف لصف مختلف، ومش بيتقري بعد الرجوع.
do $do$
declare
  v_def  text;
  v_hits int;
  v_new  text := 'values (v_uid, left(''s:'' || v_sid, 200), now(), now() + make_interval(hours => v_hours))';
  v_old  text := 'values (v_uid, left(v_sid, 200), now(), now() + make_interval(hours => v_hours))';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p
   where p.proname = 'mfa_mark_session' and p.pronamespace = 'public'::regnamespace
   order by length(p.prosrc) desc
   limit 1;

  if v_def is null then
    raise exception '0417 rollback: mfa_mark_session مش موجودة';
  end if;

  v_hits := (length(v_def) - length(replace(v_def, v_new, ''))) / length(v_new);
  if v_hits = 0 then
    raise notice '0417 rollback: المفتاح الجديد مش موجود — مفيش حاجة تترجع';
    return;
  end if;
  if v_hits <> 1 then
    raise exception '0417 rollback: عدد مطابقات سطر الكتابة = % (المتوقع 1)', v_hits;
  end if;

  execute replace(v_def, v_new, v_old);
end $do$;
