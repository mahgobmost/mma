-- rollback لـ`0412`: بيشيل المُنبِّت. `customer_segment_members` بترجع لشرطها القديم لو وكيل القاعدة
-- عدّلها (وهو اللي عنده جسمها الحي).
begin;

drop function if exists public.order_counts_as_money(text);

commit;
