-- رجوع: الدالة القديمة (صف واحد في `order_counters`) زي ما كانت في `0103`.
-- السيكوينسات اللي اتعملت بتفضل — مش مؤذية، ومابتغيّرش أي رقم. لو اتحب تتمسح:
--   do $$ declare s text; begin for s in select sequencename from pg_sequences where schemaname='public' and sequencename like 'order_no_%' loop execute format('drop sequence if exists public.%I', s); end loop; end $$;
create or replace function public.next_order_no(p_ws uuid)
returns bigint
language sql
security definer
set search_path to 'public'
as $function$
  insert into order_counters (workspace_id, next_no) values (p_ws, 1)
  on conflict (workspace_id) do update set next_no = order_counters.next_no + 1
  returning next_no;
$function$;

revoke execute on function public.next_order_no(uuid) from public, anon, authenticated;
