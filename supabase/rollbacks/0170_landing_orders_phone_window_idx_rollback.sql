-- 0170_landing_orders_phone_window_idx_rollback.sql
-- الرولباك مابيفتحش ترانزاكشن بنفسه: اللي بيشغّله بيلفّه من برّه (قاعدة `scripts/rollback-guard.mjs`).
-- يشيل الفهرس. مفيش داتا بتتغيّر، والفهرس بيتبني تاني في ثانية على الحجم ده.

drop index if exists public.landing_orders_ws_phone_created_idx;

