-- 0422 (رجوع) — المقارنة الحرفية زي `0414`.
do $do$
declare
  v_def  text;
  v_hits int;
  v_new  text := 'and regexp_replace(btrim(lower(coalesce(o.address, ''''))), ''\s+'', '' '', ''g'') = regexp_replace(btrim(lower(coalesce(p_row->>''address'', ''''))), ''\s+'', '' '', ''g'')';
  v_old  text := 'and coalesce(o.address, '''') = coalesce(p_row->>''address'', '''')';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p
   where p.proname = 'order_place'
     and p.pronamespace = 'public'::regnamespace
     and pg_get_function_identity_arguments(p.oid) like 'p_row jsonb, p_lines jsonb%'
   limit 1;

  if v_def is null then
    raise exception '0422 rollback: order_place بالتوقيع ده مش موجودة';
  end if;

  v_hits := (length(v_def) - length(replace(v_def, v_new, ''))) / length(v_new);
  if v_hits = 0 then
    raise notice '0422 rollback: المقارنة المطبَّعة مش موجودة — مفيش حاجة تترجع';
    return;
  end if;
  if v_hits <> 1 then
    raise exception '0422 rollback: عدد المطابقات = % (المتوقع 1)', v_hits;
  end if;

  execute replace(v_def, v_new, v_old);
end $do$;
