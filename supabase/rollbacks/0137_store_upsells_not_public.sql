-- Undo 0137: reopen the public read exactly as 0113 had it.
grant select on public.store_upsells to anon;
drop policy if exists store_upsells_public_read on public.store_upsells;
create policy store_upsells_public_read on public.store_upsells for select to anon using (true);
