-- A new order tells the shop owner, whoever is signed in and whichever route took the order.
--
-- The storefront writes orders with the anonymous key, and `notifications` only accepts a write from a
-- workspace editor — so an order placed by a customer could never write its own alert, and the feed
-- stayed empty while orders came in.
--
-- The caller sends facts only: the order, the name, the governorate, the total. The sentence is built
-- here, so a customer's own text can never become the wording of an alert in the merchant's feed, and
-- the function answers only for a workspace that has a published store.

create or replace function public.notify_new_order(p_ws uuid, p_order uuid, p_name text, p_governorate text, p_total numeric)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_org uuid;
  v_id uuid;
  v_ok boolean;
  v_name text;
  v_gov text;
begin
  select organization_id,
         exists (select 1 from public.landing_pages p where p.workspace_id = p_ws and p.body->>'slug' is not null)
    into v_org, v_ok
    from public.workspaces where id = p_ws;

  if v_org is null or v_ok is not true then
    return null;
  end if;

  v_name := left(coalesce(nullif(btrim(p_name), ''), 'عميل'), 60);
  v_gov := left(coalesce(nullif(btrim(p_governorate), ''), 'محافظة مش مسجّلة'), 40);

  insert into public.notifications (workspace_id, organization_id, project_id, user_id, channel, event, title, body, status)
  values (
    p_ws, v_org, null, null, 'in_app', 'new_order',
    format('أوردر جديد — %s · %s · %s ج', v_name, v_gov, coalesce(p_total, 0)),
    format('أوردر %s · الإجمالي %s ج · الدفع عند الاستلام', left(coalesce(p_order::text, ''), 8), coalesce(p_total, 0)),
    'pending'
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.notify_new_order(uuid, uuid, text, text, numeric) from public;
grant execute on function public.notify_new_order(uuid, uuid, text, text, numeric) to anon, authenticated, service_role;

-- The earlier three-argument version took the wording from the caller. It is dropped so nothing can call
-- it with a title of its own choosing.
drop function if exists public.notify_new_order(uuid, text, text);
