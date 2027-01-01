-- rollback 0341 — نرجّع التجميع للـWorker.
--
-- الدالة اتولدت في 0341 ومفيش حاجة قبله بتناديها؛ الراوت عنده مسار احتياطي بيقرا الصفوف ويجمعها في
-- الذاكرة لو الدالة مش موجودة، فمسحها بيرجّع السلوك القديم (أبطأ) من غير ما الشاشة تقع.

drop function if exists public.sales_report(uuid, timestamptz, timestamptz);
drop function if exists public.order_state_norm(text);
