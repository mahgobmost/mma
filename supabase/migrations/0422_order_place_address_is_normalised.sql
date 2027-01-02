-- 0422: مقارنة العنوان في مفتاح التكرار **مطبَّعة** — مسافة زيادة مش أوردر جديد.
--
-- **العيب المقيس (مراجعة Muse على `745c979`):** `0414` ضاف العنوان لمفتاح التكرار بمقارنة حرفية
-- (`coalesce(o.address,'') = coalesce(p_row->>'address','')`). يعني «١٢ شارع الجيش» و«١٢  شارع الجيش»
-- (مسافتين) عنوانين مختلفين → أوردرين لنفس العميل ونفس الطلب. التطبيع المطلوب هو اللي بيعمله
-- `addressIsReal` في الكود (تشذيب) + ضغط المسافات الداخلية + تجاهل حالة الحروف اللاتينية.
--
-- **واختيار الدالة:** `0414` كان بياخد التعريف بـ`order by length(prosrc) desc` — لو فيه overload
-- تاني للدالة، ممكن ياخد النسخة الغلط. هنا الاختيار **بالتوقيع** (٧ باراميترات، الأول `jsonb` والتاني
-- `jsonb`)، والفشل بصوت عالي لو مفيش ولا واحدة مطابقة.
--
-- Rollback: supabase/migrations/0422_order_place_address_is_normalised.rollback.sql
do $do$
declare
  v_def  text;
  v_new  text;
  v_hits int;
  v_old  text := 'and coalesce(o.address, '''') = coalesce(p_row->>''address'', '''')';
  v_want text := 'and regexp_replace(btrim(lower(coalesce(o.address, ''''))), ''\s+'', '' '', ''g'') = regexp_replace(btrim(lower(coalesce(p_row->>''address'', ''''))), ''\s+'', '' '', ''g'')';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p
   where p.proname = 'order_place'
     and p.pronamespace = 'public'::regnamespace
     and pg_get_function_identity_arguments(p.oid) like 'p_row jsonb, p_lines jsonb%'
   limit 1;

  if v_def is null then
    raise exception '0422: order_place(p_row jsonb, p_lines jsonb, ...) مش موجودة بالتوقيع ده';
  end if;

  if position('regexp_replace' in v_def) > 0 and position('coalesce(p_row->>''address''' in v_def) = 0 then
    raise notice '0422: مطبّق بالفعل';
    return;
  end if;

  v_hits := (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old);
  if v_hits <> 1 then
    raise exception '0422: عدد مطابقات سطر العنوان = % (المتوقع 1) — الجسم اتغيّر، راجع قبل التطبيق', v_hits;
  end if;

  v_new := replace(v_def, v_old, v_want);
  execute v_new;
end $do$;
