-- 0403_order_place_idempotency_skips_duplicate_look.rollback.sql
-- بيرجّع الشرط لشكله القديم: الفحص القديم يتطبق على كل الصفوف، بمفتاح أو بغيره.
do $do$
declare
  v_def  text;
  v_hits int;
  v_want text := 'if v_phone is not null and p_row ? ''total'' then';
  v_old  text := 'if v_phone is not null and p_row ? ''total'' and coalesce(p_row->>''idempotency_status'', '''') <> ''keyed'' then';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p
   where p.proname = 'order_place' and p.pronamespace = 'public'::regnamespace
   order by length(p.prosrc) desc
   limit 1;

  if v_def is null then
    raise exception '0403 rollback: order_place مش موجودة';
  end if;

  if position(v_old in v_def) = 0 then
    raise notice '0403 rollback: مش مطبّق، مفيش حاجة تترجع';
    return;
  end if;

  v_hits := (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old);
  if v_hits <> 1 then
    raise exception '0403 rollback: عدد مطابقات الشرط = % (المتوقع 1)', v_hits;
  end if;

  execute replace(v_def, v_old, v_want);
end $do$;
