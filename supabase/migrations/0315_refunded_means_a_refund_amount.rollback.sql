begin;
alter table public.store_returns drop constraint if exists store_returns_refunded_needs_amount;
commit;
