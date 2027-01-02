-- 0414 rollback: العنوان يرجع بره مفتاح التكرار (نفس سلوك ما قبل الميجريشن).
--
-- Rollback لميجريشن 0414_order_place_dedupe_address.
do $do$
declare
  v_def  text;
  v_hits int;
  v_old  text := E'\n       and coalesce(o.address, '''') = coalesce(p_row->>''address'', '''')';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p
   where p.proname = 'order_place' and p.pronamespace = 'public'::regnamespace
   order by length(p.prosrc) desc
   limit 1;

  if v_def is null then
    raise exception '0414 rollback: order_place مش موجودة';
  end if;

  v_hits := (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old);
  if v_hits = 0 then
    raise notice '0414 rollback: الشرط مش موجود — مفيش حاجة تتشال';
    return;
  end if;
  if v_hits <> 1 then
    raise exception '0414 rollback: عدد مطابقات شرط العنوان = % (المتوقع 1)', v_hits;
  end if;

  execute replace(v_def, v_old, '');
end $do$;
