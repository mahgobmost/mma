-- 0414: العنوان جزء من مفتاح التكرار — عنوانين مختلفين = أوردرين، مش أوردر واحد.
--
-- **العيب المقيس:** طلبين لنفس التليفون ونفس المنتج بعنوانين مختلفين في أقل من دقيقتين بيرجّعوا **نفس
-- رقم الأوردر**. العميلة اللي بتطلب لعنوانين (بيت الشغل وبيت أهلها) بتفقد الطلب التاني بصمت.
-- السبب: فحص التكرار في `order_place` بيقارن (مساحة · تليفون · منتج · باكدج · إجمالي) ومابيشوفش العنوان،
-- والعنوانين بنفس الإجمالي.
--
-- **القاعدة:** العنوان اللي بيتسلّم عليه جزء من هوية الأوردر. نفس العنوان = نفس الأوردر (حماية من
-- الدوس المزدوج زي ما هي)، وعنوان مختلف = أوردر تاني.
--
-- **ليه تعديل مش إعادة كتابة:** جسم `order_place` ~٢٧ ألف حرف، وإعادة كتابته بتخاطر بفقدان سطر. الملف ده
-- بيقرا التعريف الحي بـ`pg_get_functiondef`، بيتأكد إن سطر المقارنة موجود **مرة واحدة بالظبط**، ويضيف
-- شرط العنوان جنبه. لو الجسم اتغيّر، الملف بيفشل بصوت عالي ومابيلمسش حاجة.
--
-- Rollback: supabase/migrations/0414_order_place_dedupe_address.rollback.sql
do $do$
declare
  v_def  text;
  v_new  text;
  v_hits int;
  v_old  text := '       and o.total::numeric is not distinct from nullif(p_row->>''total'', '''')::numeric';
  v_want text := v_old || E'\n       and coalesce(o.address, '''') = coalesce(p_row->>''address'', '''')';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p
   where p.proname = 'order_place' and p.pronamespace = 'public'::regnamespace
   order by length(p.prosrc) desc
   limit 1;

  if v_def is null then
    raise exception '0414: order_place مش موجودة';
  end if;

  if position(v_want in v_def) > 0 then
    raise notice '0414: مطبّق بالفعل';
    return;
  end if;

  v_hits := (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old);
  if v_hits <> 1 then
    raise exception '0414: عدد مطابقات سطر الإجمالي = % (المتوقع 1) — الجسم اتغيّر، راجع قبل التطبيق', v_hits;
  end if;

  v_new := replace(v_def, v_old, v_want);
  execute v_new;
end $do$;
