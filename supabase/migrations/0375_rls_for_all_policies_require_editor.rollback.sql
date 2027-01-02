-- رجوع: إعادة السياسات لشكلها القديم (عضوية في القراءة والكتابة).
-- **تحذير:** الرجوع ده بيفتح الثقب تاني. مطلوب بس لو الإصلاح كسر مسار مشروّع.
begin;

alter policy store_theme_member_write on public.store_theme
  using (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_member(p.workspace_id)))
  with check (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_member(p.workspace_id)));

alter policy store_theme_draft_member on public.store_theme_draft
  using (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_member(p.workspace_id)))
  with check (exists (select 1 from public.landing_pages p where p.id = store_id and public.is_workspace_member(p.workspace_id)));

alter policy plugins_all on public.plugins using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
alter policy plugin_runs_all on public.plugin_runs using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
alter policy experiments_all on public.experiments using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
alter policy experiment_variants_all on public.experiment_variants using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
alter policy copy_drafts_all on public.copy_drafts using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
alter policy layer_runs_all on public.layer_runs using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
alter policy landing_brief_generations_own on public.landing_brief_generations using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
drop policy if exists hook_library_read on public.hook_library;
drop policy if exists hook_library_admin_write on public.hook_library;
create policy hook_library_write on public.hook_library for all to authenticated
  using (exists (select 1 from public.memberships m where m.user_id = auth.uid() and m.deleted_at is null))
  with check (exists (select 1 from public.memberships m where m.user_id = auth.uid() and m.deleted_at is null));

commit;
