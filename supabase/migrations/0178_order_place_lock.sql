-- 0176 — placing an order under one lock, so the limit is a limit.
--
-- The route counts the orders from one phone, then inserts. Two requests in the same second both read a
-- count under the limit and both write: the limit stops a person pressing the button twice, not a burst.
-- This function does the count and the insert inside one transaction, behind an advisory lock keyed on
-- (workspace, phone), so a second order from the same number waits for the first to commit and sees its
-- row. The row itself is passed as jsonb: the routes keep owning the shape, and the function only owns
-- the order of the two steps.
create or replace function public.order_place(
  p_row jsonb,
  p_phone_limit integer default 6,
  p_ip_limit integer default 10,
  p_window interval default interval '1 hour'
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws uuid;
  v_phone text;
  v_ip text;
  v_phone_count integer;
  v_ip_count integer;
  v_id uuid;
begin
  v_ws := nullif(p_row->>'workspace_id', '')::uuid;
  v_phone := nullif(btrim(coalesce(p_row->>'phone', '')), '');
  v_ip := nullif(btrim(coalesce(p_row->>'ip', '')), '');

  -- No workspace, nothing to count against. The caller decides what to do with that.
  if v_ws is null then
    return jsonb_build_object('ok', false, 'code', 'missing_workspace');
  end if;

  -- One lock per number in one shop. Orders from other numbers do not wait on this one.
  perform pg_advisory_xact_lock(hashtextextended(v_ws::text || ':' || coalesce(v_phone, ''), 0));

  if v_phone is not null then
    select count(*) into v_phone_count
      from public.landing_orders
     where workspace_id = v_ws
       and phone = v_phone
       and created_at >= now() - p_window
       and status <> 'cancelled';
    if v_phone_count >= p_phone_limit then
      return jsonb_build_object('ok', false, 'code', 'too_many_orders', 'scope', 'phone', 'count', v_phone_count);
    end if;
  end if;

  if v_ip is not null then
    select count(*) into v_ip_count
      from public.landing_orders
     where workspace_id = v_ws
       and ip = v_ip
       and created_at >= now() - p_window
       and status <> 'cancelled';
    if v_ip_count >= p_ip_limit then
      return jsonb_build_object('ok', false, 'code', 'too_many_orders', 'scope', 'ip', 'count', v_ip_count);
    end if;
  end if;

  insert into public.landing_orders
  select * from jsonb_populate_record(null::public.landing_orders, p_row)
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- The routes call it with the service key. A browser cannot place an order through it, and it is not a
-- way around the table's policy: it writes one row, for the workspace the row itself names.
revoke all on function public.order_place(jsonb, integer, integer, interval) from public;
revoke all on function public.order_place(jsonb, integer, integer, interval) from anon, authenticated;
grant execute on function public.order_place(jsonb, integer, integer, interval) to service_role;

-- The two counts read by (workspace, phone, time) and (workspace, ip, time). The phone index is 0170's;
-- the ip one has no index yet and would scan the table on every order.
create index if not exists landing_orders_ws_ip_created_idx
  on public.landing_orders (workspace_id, ip, created_at desc);

comment on function public.order_place(jsonb, integer, integer, interval) is
  'إدخال أوردر تحت قفل استشاري لكل (مساحة، رقم): العدّ والإدخال في ترانزاكشن واحدة، فالحد ذرّي. بيرجّع {ok, id} أو {ok:false, code, scope, count}.';
