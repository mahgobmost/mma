-- 0251 rollback
-- ملاحظة: الصفوف اللي اتحذفت (8a323601) واللي اتغيّرت حالتها (refunded → received)
-- مفيش رجوع آلي ليها. الرجوع ده بيرجّع القيود والحُرّاس بس.

begin;

drop trigger if exists guard_return_needs_real_order on public.store_returns;
drop function if exists public.guard_return_needs_real_order();

drop index if exists public.store_returns_one_active;

alter table public.store_returns drop constraint if exists store_returns_refunded_needs_amount;

create constraint trigger store_returns_refund_needs_amount
  after insert or update of status, amount on public.store_returns
  deferrable initially deferred
  for each row execute function public.check_refund_amount();

commit;
