-- رجوع `0431`: نرجّع الشكل اللي كان موجود (`store_domains_member` واحدة `for all`).
--
-- التراجع بيعيد الثغرة بالضبط كما كانت — وده المقصود: التراجع بترجّع الحالة السابقة، مش حالة أفضل.
-- السياسات التلاتة اللي اتولدت في `0431` بتتشال، والقراءة بترجع للعضوية عن طريق `using` في `for all`.
-- مفيش بيانات بتتلمس: ده تغيير سياسات بس.

drop policy if exists store_domains_read on public.store_domains;
drop policy if exists store_domains_insert on public.store_domains;
drop policy if exists store_domains_update on public.store_domains;
drop policy if exists store_domains_delete on public.store_domains;

create policy store_domains_member on public.store_domains for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists settings_read on public.settings;
drop policy if exists settings_insert on public.settings;
drop policy if exists settings_update on public.settings;
drop policy if exists settings_delete on public.settings;

create policy set_all on public.settings for all to public
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists store_theme_read on public.store_theme;
drop policy if exists store_theme_insert on public.store_theme;
drop policy if exists store_theme_update on public.store_theme;
drop policy if exists store_theme_delete on public.store_theme;
create policy store_theme_member_write on public.store_theme for all to authenticated
  using (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_member(p.workspace_id)))
  with check (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_member(p.workspace_id)));

drop policy if exists store_theme_draft_read on public.store_theme_draft;
drop policy if exists store_theme_draft_insert on public.store_theme_draft;
drop policy if exists store_theme_draft_update on public.store_theme_draft;
drop policy if exists store_theme_draft_delete on public.store_theme_draft;
create policy store_theme_draft_member on public.store_theme_draft for all to authenticated
  using (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_member(p.workspace_id)))
  with check (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_member(p.workspace_id)));
