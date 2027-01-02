-- رجوع مفتاح التكرار — بلا transaction: اللي بيشغّله بيلفّه.
drop function if exists public.order_by_idempotency(uuid, text);
drop index if exists public.landing_orders_idempotency_key_idx;
alter table public.landing_orders drop constraint if exists landing_orders_idempotency_status_check;
alter table public.landing_orders drop column if exists idempotency_fingerprint;
alter table public.landing_orders drop column if exists idempotency_status;
alter table public.landing_orders drop column if exists idempotency_key;
