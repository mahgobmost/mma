-- 0386_orders_page_cursor.rollback — rollback لـ orders_page_cursor.
--
-- الدالتين دول **جديدين** (٠٣٨٦): محدش بيندههم غير الشاشة الجديدة. إسقاطهم بيرجّع الحالة اللي كانت بالحرف —
-- `orders_page` و`orders_page_risk` مااتلمستش في الميجريشن ده، فالبيانات والشاشة الحالية زي ما هي.
drop function if exists public.orders_page_cursor(text,text,integer,text,text,text,date,date,boolean,uuid,timestamptz,uuid);
drop function if exists public.orders_page_risk_cursor(text,text,integer,text,text,text,date,date,boolean,uuid,timestamptz,uuid);

drop index if exists public.landing_orders_workspace_created_id_idx;
