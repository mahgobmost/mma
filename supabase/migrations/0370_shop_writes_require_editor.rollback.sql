-- rollback: يرجّع سياسات الكتابة لحالتها اللي كانت بتسأل «إنت عضو؟» بس.
--
-- الرجوع ده بيفتح الباب اللي الميجريشن قفلته، فبيتكتب صريح: اللي بيرجّع بيعرف إنه بيرجّع قرار صلاحيات،
-- مش بيصلّح عطل.

drop policy if exists landing_pages_member_insert on public.landing_pages;
create policy landing_pages_member_insert on public.landing_pages for insert to authenticated
  with check (
    workspace_id is not null
    and exists (select 1 from public.memberships m where m.workspace_id = landing_pages.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
  );

drop policy if exists landing_pages_member_update on public.landing_pages;
create policy landing_pages_member_update on public.landing_pages for update to authenticated
  using (
    workspace_id is not null
    and exists (select 1 from public.memberships m where m.workspace_id = landing_pages.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
  )
  with check (
    workspace_id is not null
    and exists (select 1 from public.memberships m where m.workspace_id = landing_pages.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
  );

drop policy if exists landing_pages_member_delete on public.landing_pages;
create policy landing_pages_member_delete on public.landing_pages for delete to authenticated
  using (
    workspace_id is not null
    and exists (select 1 from public.memberships m where m.workspace_id = landing_pages.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
  );

drop policy if exists shipping_rates_write on public.shipping_rates;
create policy shipping_rates_write on public.shipping_rates for all to authenticated
  using (
    exists (select 1 from public.memberships m where m.workspace_id = shipping_rates.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
  )
  with check (
    exists (select 1 from public.memberships m where m.workspace_id = shipping_rates.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
  );

drop policy if exists store_shipping_rules_write on public.store_shipping_rules;
create policy store_shipping_rules_write on public.store_shipping_rules for all to authenticated
  using (
    exists (select 1 from public.memberships m where m.workspace_id = store_shipping_rules.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
  )
  with check (
    exists (select 1 from public.memberships m where m.workspace_id = store_shipping_rules.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
  );

drop policy if exists blocked_phones_insert on public.blocked_phones;
create policy blocked_phones_insert on public.blocked_phones for insert to authenticated
  with check (
    exists (select 1 from public.memberships m where m.workspace_id = blocked_phones.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
    and (blocked_by is null or blocked_by = auth.uid())
  );

drop policy if exists blocked_phones_delete on public.blocked_phones;
create policy blocked_phones_delete on public.blocked_phones for delete to authenticated
  using (
    exists (select 1 from public.memberships m where m.workspace_id = blocked_phones.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
  );

drop policy if exists landing_orders_update on public.landing_orders;
create policy landing_orders_update on public.landing_orders for update to authenticated
  using (
    workspace_id is not null
    and exists (select 1 from public.memberships m where m.workspace_id = landing_orders.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
  )
  with check (
    workspace_id is not null
    and exists (select 1 from public.memberships m where m.workspace_id = landing_orders.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
  );

drop policy if exists landing_orders_delete on public.landing_orders;
create policy landing_orders_delete on public.landing_orders for delete to authenticated
  using (
    workspace_id is not null
    and exists (select 1 from public.memberships m where m.workspace_id = landing_orders.workspace_id and m.user_id = auth.uid() and m.deleted_at is null)
  );
