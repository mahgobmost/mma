-- 0182_schedules_delete.sql
-- الجدول كان عليه select/insert/update وبس — يعني جدول اتضاف بالغلط مفيش منه خروج، و«وقّف» بتسيبه
-- في القايمة للأبد. السياسة دي بتكمّل اللي في 0030 (نفس الشرط: editor على مساحة العمل).
-- `jobs` مش بيشاور على جدول، فمسح الصف مابيسيبش حاجة معلّقة.
--
-- idempotent: السياسة موجودة على قواعد اتظبطت قبل كده (0193 عند ماسك الداتابيز)، والملف لازم ينفع
-- يتطبق في أي مكان من غير ما يفشل بـ«policy already exists».
drop policy if exists schedules_delete on public.schedules;

create policy schedules_delete on public.schedules for delete using (is_workspace_editor(workspace_id));

grant delete on public.schedules to authenticated;
