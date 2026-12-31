-- A new order tells the shop owner, whoever is signed in and whichever route took the order.
--
-- The storefront writes orders with the anonymous key, and `notifications` only accepts a write from a
-- workspace editor — so an order placed by a customer could never write its own alert, and the feed
-- stayed empty while orders came in. This function does the one write the order needs, as the database
-- owner, and nothing else: the workspace decides its own organization, and the row is left `pending`
-- until a channel actually delivers it.

create or replace function public.notify_new_order(p_ws uuid, p_title text, p_body text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_org uuid;
  v_id uuid;
begin
  select organization_id into v_org from public.workspaces where id = p_ws;
  if v_org is null then
    return null;
  end if;
  insert into public.notifications (workspace_id, organization_id, project_id, user_id, channel, event, title, body, status)
  values (p_ws, v_org, null, null, 'in_app', 'new_order', left(coalesce(p_title, 'أوردر جديد'), 200), left(p_body, 2000), 'pending')
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.notify_new_order(uuid, text, text) from public;
grant execute on function public.notify_new_order(uuid, text, text) to anon, authenticated, service_role;
