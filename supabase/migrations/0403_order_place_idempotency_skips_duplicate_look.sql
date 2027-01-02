-- 0403: الأوردر اللي جاي بمفتاح تكرار مايتوقفش على فحص «نفس المحتوى في دقيقتين».
--
-- **العيب المقيس:** بعد `0387`، طلبين بمفتاحين **مختلفين** ونفس المحتوى (نفس التليفون والمنتج
-- والإجمالي) في أقل من دقيقتين كانوا بيرجّعوا **نفس الأوردر** بـ`duplicate=true`. السبب مش بوابة
-- المفتاح: `order_place` نفسها فيها فحص تكرار قديم (`0326`) على
-- (workspace + phone_key + product_id + bundle + total) خلال دقيقتين.
-- القياس قبل: مفتاح جديد → نفس الأوردر (100026). بعد: مفتاح جديد → أوردر جديد (100030).
--
-- **القاعدة:** المفتاح بقى العقد. صف `idempotency_status = 'keyed'` بيتخطى الفحص القديم؛
-- و`missing`/`invalid` بيفضل عليهم الفحص زي ما هو (مسارات قديمة لسه محتاجة الحماية).
--
-- **ليه تعديل مش إعادة كتابة:** `order_place` جسمها ~٢٧٫٦ ألف حرف، وإعادة كتابتها بالكامل في ميجريشن
-- بتخاطر بفقدان سطر. الملف ده بيقرا التعريف الحي بـ`pg_get_functiondef`، بيتأكد إن الشرط موجود
-- **مرة واحدة بالظبط**، ويستبدله. لو الجسم اتغيّر لأي سبب، الملف **بيفشل بصوت عالي** ومابيلمسش حاجة.
--
-- Rollback: supabase/migrations/0403_order_place_idempotency_skips_duplicate_look.rollback.sql
do $do$
declare
  v_def  text;
  v_new  text;
  v_hits int;
  v_old  text := 'if v_phone is not null and p_row ? ''total'' then';
  v_want text := 'if v_phone is not null and p_row ? ''total'' and coalesce(p_row->>''idempotency_status'', '''') <> ''keyed'' then';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p
   where p.proname = 'order_place' and p.pronamespace = 'public'::regnamespace
   order by length(p.prosrc) desc
   limit 1;

  if v_def is null then
    raise exception '0403: order_place مش موجودة';
  end if;

  if position(v_want in v_def) > 0 then
    raise notice '0403: مطبّق بالفعل';
    return;
  end if;

  v_hits := (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old);
  if v_hits <> 1 then
    raise exception '0403: عدد مطابقات الشرط = % (المتوقع 1) — الجسم اتغيّر، راجع قبل التطبيق', v_hits;
  end if;

  v_new := replace(v_def, v_old, v_want);
  execute v_new;
end $do$;
