-- The upsell links are not public data.
--
-- `0113` opened `store_upsells` to `anon` with `using (true)`: any visitor on the internet could read
-- the product links of every workspace, not only the shop they were browsing. That is the same shape
-- that was closed on `store_posts_public` and `prompt_registry`.
--
-- Nothing reads this table without a session today: the only reader is the studio's own
-- `components/product-upsells.tsx`, which runs as the signed-in merchant. The storefront does not show
-- these cards yet. So the public grant is exposure with no reader, and it goes. When the cards are
-- wired to the shop, the page reads them on the server with the service key — one shop's links for one
-- request, never the whole table for the world.
begin;

drop policy if exists store_upsells_public_read on public.store_upsells;
revoke select on public.store_upsells from anon;

-- What is left: members read, editors write. Said here so the next reader of the file knows the rule.
do $$
declare v_policies text;
begin
  select string_agg(policyname, ', ' order by policyname) into v_policies
    from pg_policies where schemaname = 'public' and tablename = 'store_upsells';
  raise notice 'store_upsells policies now: %', coalesce(v_policies, 'none');
end $$;

commit;
