-- سياسات `for all` كانت بتفحص العضوية بس: المشاهد (viewer) يقدر يكتب ويحذف.
--
-- الإصلاح اللي اتعمل في `0370` غطّى `landing_orders` و`store_products`. الفحص الكامل على كل الميجريشنات
-- (آخر تعريف لكل سياسة، مش أول واحد) لقى **١٠ جداول** لسه بنفس الشكل:
--   for all using (workspace_id in (select … from memberships …)) with check (نفس الشرط)
-- مفيش `is_workspace_editor` في أي جزء منهم، فالـviewer بيكتب.
--
-- الإصلاح: القراءة تفضل للعضو (`using`)، والكتابة تبقى للمحرّر (`with check`). ده نفس الشكل اللي
-- `settings` و`clients` و`projects` شغالين بيه من الأصل — فمفيش نموذج جديد، ده توحيد.
--
-- **الأخطر `store_theme` و`store_theme_draft`:** المشاهد كان بيغيّر شكل المتجر المنشور.
begin;

-- landing_pages/store_theme: السياسة بتقارن store_id بصفحة، فالشرط بيحافظ على نفس الربط.
alter policy store_theme_member_write on public.store_theme
  using (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_member(p.workspace_id)))
  with check (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_editor(p.workspace_id)));

alter policy store_theme_draft_member on public.store_theme_draft
  using (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_member(p.workspace_id)))
  with check (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_editor(p.workspace_id)));

-- الجداول اللي شرطها على workspace_id مباشرة.
alter policy plugins_all on public.plugins
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

alter policy plugin_runs_all on public.plugin_runs
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

alter policy experiments_all on public.experiments
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

alter policy experiment_variants_all on public.experiment_variants
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

alter policy copy_drafts_all on public.copy_drafts
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

alter policy layer_runs_all on public.layer_runs
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

alter policy landing_brief_generations_own on public.landing_brief_generations
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

-- hook_library: مكتبة عامة بيشوفها كل التجار — محتوى منسّق من المنصة، مش محتوى تاجر.
--
-- السياسة القديمة كانت بتسمح لأي عضو في أي مساحة يعدّل مكتبة مشتركة: تعديل تاجر بيغيّر اللي كل التجار
-- بيشوفوه. الاختيار هنا: **القراية لأي مستخدم مسجّل، والكتابة لأدمن المنصة بس**. لو التجار عايزين يضيفوا
-- هوكس خاصة بيهم، دي تبقى جدول `workspace_hook_library` بـ`workspace_id` — مش توسيع للجدول ده.
drop policy if exists hook_library_write on public.hook_library;

create policy hook_library_read on public.hook_library
  for select to authenticated
  using (true);

create policy hook_library_admin_write on public.hook_library
  for all to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

commit;
