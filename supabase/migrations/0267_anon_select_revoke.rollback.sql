-- 0267 rollback: إرجاع SELECT لـanon على نفس الجداول

begin;

do $$
declare t record; n int := 0;
begin
  for t in
    select c.relname
      from pg_class c
     where c.relnamespace = 'public'::regnamespace
       and c.relkind = 'r'
       and not has_table_privilege('anon', c.oid, 'select')
     order by 1
  loop
    execute format('grant select on public.%I to anon', t.relname);
    n := n + 1;
  end loop;
  raise notice '0267 rollback: رجّعت SELECT لـanon على % جدول', n;
end $$;

commit;
