-- rollback 0335 — نرجّع القاعدة زي ما كانت قبل ملاحظات العملاء.
--
-- الجدول اتولد في 0335 بـcreate table مع if not exists ومفيش حاجة قبله بتقراه، فالإرجاع = مسحه.
-- السياسات والفهرس بيروحوا مع الجدول.

drop policy if exists store_customer_notes_read on public.store_customer_notes;
drop policy if exists store_customer_notes_write on public.store_customer_notes;
drop policy if exists store_customer_notes_update on public.store_customer_notes;

drop index if exists public.store_customer_notes_tags_idx;

drop table if exists public.store_customer_notes;
