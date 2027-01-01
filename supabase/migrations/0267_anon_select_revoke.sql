-- 0267: سحب SELECT عن anon من كل الجداول ما عدا 5
-- قرار صاحب المنتج: anon يفضل يقدر يقرا store_products · store_variants · landing_pages ·
--   landing_orders · store_reviews بس. الباقي بيتقرا بتوكن المستخدم مش كزائر.
-- ملاحظة: مفيش grants على مستوى العمود زيادة على الجدول (اتأكدت)، فسحب SELECT من الجدول كفاية.

begin;

do $$
declare t record; n int := 0;
begin
  for t in
    select c.relname
      from pg_class c
     where c.relnamespace = 'public'::regnamespace
       and c.relkind = 'r'
       and c.relname not in ('store_products','store_variants','landing_pages','landing_orders','store_reviews')
       and has_table_privilege('anon', c.oid, 'select')
     order by 1
  loop
    execute format('revoke select on public.%I from anon', t.relname);
    n := n + 1;
  end loop;
  raise notice '0267: سحبت SELECT عن anon من % جدول', n;
end $$;

commit;
