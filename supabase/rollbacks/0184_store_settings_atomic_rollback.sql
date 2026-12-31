-- rollback for 0184_store_settings_atomic.sql
-- بترجّع الشاشة للطريقة القديمة (قراءة في المتصفح + كتابة الجسم كله). مابتلمسش أي صف.
drop function if exists public.save_store_options(uuid, jsonb);
