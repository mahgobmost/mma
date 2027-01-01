-- 0299 rollback: العمود بس هو اللي بيتشال. مفيش صف بيتلمس ومفيش مبلغ بيترجع.
begin;

alter table public.landing_orders drop column if exists paid_at;

commit;
