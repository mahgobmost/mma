-- 0172_stock_adjust_rollback.sql
-- يشيل دالة `stock_adjust`. مفيش داتا بتتغيّر: الحركات اللي كتبتها بتفضل في الدفتر (وهي صح).
-- بعد الرولباك الراوت لازم يرجّع للـinsert اليدوي اللي كان — واللي بيرفضه RLS.
-- مفيش begin/commit هنا: الملف بيتحطّ جوّه ترانزاكشن الاختبار من برّه.
drop function if exists public.stock_adjust(uuid, uuid, uuid, integer, text, text);
