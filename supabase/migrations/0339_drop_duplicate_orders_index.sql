-- 0339 — مسح فهرس مكرر على `landing_orders`.
--
-- `0338` ضاف `landing_orders_workspace_created_idx (workspace_id, created_at)`، و`landing_orders_workspace_idx`
-- على `(workspace_id, created_at desc)` موجود من قبل. بوستجريس بيقرا نفس الفهرس لأي اتجاه (بيقراه بالعكس)،
-- فالتاني نسخة مكررة: مساحة على قاعدة ٣٧٥MB من ٥٠٠، وكتابة أبطأ على كل أوردر جديد، بلا قراية أسرع.
--
-- بيتشغّل بعد ما `0337` تستقر، وقبلها أو بعدها مش فارق: مسح فهرس مش مستخدم مابيغيّرش نتيجة أي استعلام.

drop index if exists public.landing_orders_workspace_created_idx;
