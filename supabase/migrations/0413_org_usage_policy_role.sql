-- تضييق `organization_usage.org_usage_owner`: دورها `public` — المفروض `authenticated`.
-- `has_permission` بترجع false للـanon أصلًا (مفيش `auth.uid()`)، فالتضييق مش بيسدّ حفرة مفتوحة،
-- لكن `public` معناها إن أي دور جديد يتعمل في المستقبل بيرث الوصول من غير قرار. التضييق بيقفل ده.
-- ملاحظة: نفس السياسة `for all` بـ`using` و`check` على `has_permission(organization_id,'org.manage')`
-- يعني مش حفرة حذف (مش member)، فالتغيير على الدور بس.
alter policy org_usage_owner on public.organization_usage to authenticated;
