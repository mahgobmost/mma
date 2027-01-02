-- 0431: سياسات `FOR ALL` بتمنح المشاهد حذف — الشكل الصح مفصول بالعملية.
--
-- **الحالة الحية مش زي الملفات:** القياس على `pg_policies` بيقول إن `store_domains` عندها أربع سياسات
-- مفصولة أصلًا، والملفات بتقول `store_domains_member` واحدة `for all`. الميجريشن ده **بيوفّق الاتنين**:
-- بيسقط الأسماء القديمة لو موجودة، وبيعيد بناء الشكل المفصول بنفس الأسماء — فالنتيجة واحدة على أي
-- قاعدة، والقاعدة اللي فيها الشكل الصح بتفضل زي ما هي.
--
-- السياسة القديمة (`0199`): `for all to authenticated using (is_workspace_member) with check (is_workspace_editor)`.
-- الـ`with check` بيمنع الكتابة، لكن **`delete` مابيستخدمش `with check` خالص** — بيسأل `using` بس.
-- فاللي بيقرا المتجر (viewer) كان بيقدر يمسح دومين المتجر. `0375` أسقطت `store_domains_write` و
-- `store_domains_all` وسابت `store_domains_member` — فالسياسة القديمة فضلت شغالة، والـpermissive بتتجمع بـOR.
--
-- الشكل الصح: سياسة قراءة للعضوية، وتلات سياسات كتابة للمحرر/المالك، ومفيش `for all` على الجدول.
-- **القراءة للعضوية مش للعامة:** دومين المتجر بيخص مساحة، وقرايته من غير عضوية تسريب.

drop policy if exists store_domains_member on public.store_domains;
drop policy if exists store_domains_all on public.store_domains;
drop policy if exists store_domains_write on public.store_domains;

drop policy if exists store_domains_read on public.store_domains;
create policy store_domains_read on public.store_domains for select to public
  using (public.is_workspace_member(workspace_id));
drop policy if exists store_domains_insert on public.store_domains;
create policy store_domains_insert on public.store_domains for insert to public
  with check (public.is_workspace_editor(workspace_id));
drop policy if exists store_domains_update on public.store_domains;
create policy store_domains_update on public.store_domains for update to public
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));
drop policy if exists store_domains_delete on public.store_domains;
create policy store_domains_delete on public.store_domains for delete to public
  using (public.is_workspace_editor(workspace_id));

comment on policy store_domains_read on public.store_domains is
  'القراءة لكل عضو في المساحة. الكتابة والحذف للمحرر/المالك — `delete` بيسأل `using` بس، فسياسة `for all` بتمنحه للمشاهد.';

-- `settings.set_all` (`0001_init:280`): `for all using (is_workspace_member)` — نفس الفخ بالحرف.
-- المشاهد بيقرا إعدادات المتجر (صح) وبيمسحها (مش صح): الشحن والتحصيل والعملة والضرائب كلها صفوف هنا.
-- الحذف والكتابة للمحرر/المالك، والقراءة للعضوية.
drop policy if exists set_all on public.settings;
drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select to public
  using (public.is_workspace_member(workspace_id));
drop policy if exists settings_insert on public.settings;
create policy settings_insert on public.settings for insert to public
  with check (public.is_workspace_editor(workspace_id));
drop policy if exists settings_update on public.settings;
create policy settings_update on public.settings for update to public
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));
drop policy if exists settings_delete on public.settings;
create policy settings_delete on public.settings for delete to public
  using (public.is_workspace_editor(workspace_id));

-- `store_theme_member_write` و`store_theme_draft_member` (`0109:35-42`): `for all` بـ`using` **و**
-- `with check` على العضوية — يعني المشاهد بيقرا الثيم **وبيغيّره ويمسحه**. ده أسوأ من الحذف لوحده:
-- شكل المتجر كله بيتبدّل من حساب بيقرا بس. الكتابة للمحرر/المالك، والقراءة للعضوية.
drop policy if exists store_theme_member_write on public.store_theme;
drop policy if exists store_theme_read on public.store_theme;
create policy store_theme_read on public.store_theme for select to public
  using (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_member(p.workspace_id)));
drop policy if exists store_theme_insert on public.store_theme;
create policy store_theme_insert on public.store_theme for insert to public
  with check (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_editor(p.workspace_id)));
drop policy if exists store_theme_update on public.store_theme;
create policy store_theme_update on public.store_theme for update to public
  using (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_editor(p.workspace_id)))
  with check (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_editor(p.workspace_id)));
drop policy if exists store_theme_delete on public.store_theme;
create policy store_theme_delete on public.store_theme for delete to public
  using (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_editor(p.workspace_id)));

drop policy if exists store_theme_draft_member on public.store_theme_draft;
drop policy if exists store_theme_draft_read on public.store_theme_draft;
create policy store_theme_draft_read on public.store_theme_draft for select to public
  using (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_member(p.workspace_id)));
drop policy if exists store_theme_draft_insert on public.store_theme_draft;
create policy store_theme_draft_insert on public.store_theme_draft for insert to public
  with check (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_editor(p.workspace_id)));
drop policy if exists store_theme_draft_update on public.store_theme_draft;
create policy store_theme_draft_update on public.store_theme_draft for update to public
  using (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_editor(p.workspace_id)))
  with check (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_editor(p.workspace_id)));
drop policy if exists store_theme_draft_delete on public.store_theme_draft;
create policy store_theme_draft_delete on public.store_theme_draft for delete to public
  using (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_editor(p.workspace_id)));
