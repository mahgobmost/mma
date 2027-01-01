-- rollback 0339 — نرجّع الفهرس اللي اتشال.
--
-- الرجوع بيرجّع الفهرس بنفس تعريف 0338 بالحرف. ملاحظة مقصودة: ده بيرجّع النسخة المكررة كمان — الرجوع
-- بيعيد الحالة اللي كانت، والقرار إنها تفضل مكررة مش قرار الرول‌باك.

create index if not exists landing_orders_workspace_created_idx
  on public.landing_orders (workspace_id, created_at);
