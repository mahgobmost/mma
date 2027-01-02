-- Rollback لـ0429: الأعمدة التلاتة بترجع فاضية (القيم اللي كانت فيها كلها NULL، فمفيش بيانات بتضيع)،
-- والتعليق على `fee` بيتشال.
begin;
alter table public.landing_orders add column if not exists cod_fee numeric(10,2);
alter table public.landing_orders add column if not exists cod_fee_fixed numeric(10,2);
alter table public.landing_orders add column if not exists cod_fee_percent numeric(6,2);
comment on column public.landing_orders.fee is null;
commit;
