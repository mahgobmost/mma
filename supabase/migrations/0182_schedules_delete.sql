-- 0182_schedules_delete.sql
-- الجدول كان عليه select/insert/update وبس — يعني جدول اتضاف بالغلط مفيش منه خروج، و«وقّف» بتسيبه
-- في القايمة للأبد. السياسة دي بتكمّل اللي في 0030 (نفس الشرط: editor على مساحة العمل).
-- `jobs` مش بيشاور على جدول، فمسح الصف مابيسيبش حاجة معلّقة.
create policy schedules_delete on public.schedules for delete using (is_workspace_editor(workspace_id));

grant delete on public.schedules to authenticated;
