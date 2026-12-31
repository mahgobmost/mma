-- 0173_landing_orders_tenant_pii_guard_rollback.sql
-- بيرجّع الثغرة: workspace_id يبقى قابل للتغيير، والـviewer يعدّل بيانات العميل.
-- مفيش begin/commit هنا.
drop trigger if exists guard_order_immutable_columns on public.landing_orders;
drop function if exists public.guard_order_immutable_columns();
