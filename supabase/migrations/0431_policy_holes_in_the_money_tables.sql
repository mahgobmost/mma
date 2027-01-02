-- 0431: الفتحات الأربعة اللي في نطاق الفلوس والصلاحيات — كل واحدة مربوطة بالعيب اللي بيسبّبه.
--
-- 1) `organization_usage` — سجل استهلاك/فوترة. `0426` قفل **المسح** بس؛ الـ`update` فضل مفتوح
--    لصاحب المساحة، يعني العداد يتعدّل بعد ما البيل يتحسب. **append-only من العميل:** الـ`update`
--    يتقفل بـrestrictive، والـ`service_role` (اللي بيتخطى RLS) لسه بيقدر يصحّح.
-- 2) `plugin_runs` — `0424` حطت الحارس في الراوت بس. القاعدة كانت بتقبل كتابة من أي عضو كتابة.
--    سياسة restrictive بتشترط محرر على insert/update/delete.
-- 3) `landing_orders` — `0061` فيها `select` و`update` و**مفيش `delete`**: الأوردر مابيتشالش أبدًا،
--    حتى لما يكون سبام أو صف اختبار. المسح لصاحب المساحة بس، ومسجّل.
-- 4) `settings` — السياسة `set_write` بتشترط **صاحب المساحة**، فالمحرر بيحفظ إعدادات مش سرية
--    (عتبات التقييم، المحكّم المستقل) و**بيرجع صفر صف**: «اتحفظ» على شاشة ماحفظتش. المحرر يكتب
--    الإعدادات العادية، والمفاتيح السرية (توكن/مفتاح/بوابة دفع) تفضل لصاحب المساحة.
begin;

-- 1) سجل الاستهلاك: append-only من العميل.
drop policy if exists organization_usage_no_update on public.organization_usage;
create policy organization_usage_no_update on public.organization_usage
  as restrictive
  for update
  to authenticated
  using (false)
  with check (false);

-- 2) تشغيلات البلجن: الكتابة لمحرر، مش لأي عضو.
drop policy if exists plugin_runs_write_needs_editor on public.plugin_runs;
drop policy if exists plugin_runs_insert_needs_editor on public.plugin_runs;
drop policy if exists plugin_runs_update_needs_editor on public.plugin_runs;
drop policy if exists plugin_runs_delete_needs_editor on public.plugin_runs;
-- ثلاثة أفعال مسمّاة بدل `for all`: سياسة مقيدة بتضيّق الفعل اللي بتسمّيه، و`for all` بتضيّق
-- كل حاجة — وده اللي بيخلّي مراجعة السياسات تخمّن بدل ما تقرا.
create policy plugin_runs_insert_needs_editor on public.plugin_runs
  as restrictive for insert to authenticated
  with check (public.is_workspace_editor(workspace_id));
create policy plugin_runs_update_needs_editor on public.plugin_runs
  as restrictive for update to authenticated
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));
create policy plugin_runs_delete_needs_editor on public.plugin_runs
  as restrictive for delete to authenticated
  using (public.is_workspace_editor(workspace_id));

-- 3) مسح الأوردر: صاحب المساحة بس (سبام وصفوف الاختبار محتاجة تتشال).
drop policy if exists landing_orders_delete_owner on public.landing_orders;
create policy landing_orders_delete_owner on public.landing_orders
  as restrictive
  for delete
  to authenticated
  -- الدور بيتسأل من نفس الدالة اللي بقية السياسات بتسأل منها (`is_workspace_owner`)، مش باستعلام
  -- مكتوب هنا: نسختين من نفس السؤال بتفترقا مع أول تعديل على تعريف «صاحب المساحة».
  using (workspace_id is not null and public.is_workspace_owner(workspace_id));

-- 4) الإعدادات: المحرر يكتب غير السري، والسري لصاحب المساحة.
drop policy if exists set_write_editor on public.settings;
create policy set_write_editor on public.settings
  for all
  to authenticated
  using (
    public.is_workspace_editor(workspace_id)
    and key !~* '(secret|token|password|api[_-]?key|gateway|private)'
  )
  with check (
    public.is_workspace_editor(workspace_id)
    and key !~* '(secret|token|password|api[_-]?key|gateway|private)'
  );

commit;
