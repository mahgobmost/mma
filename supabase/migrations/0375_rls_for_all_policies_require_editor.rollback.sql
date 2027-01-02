-- rollback لـ`0375`: بيشيل الـ٣٦ سياسة المفرّقة (select/insert/update/delete) ويرجّع
-- سياسة `for all` واحدة لكل جدول — الشكل اللي كان قبل الإصلاح.
-- تنبيه: الشكل ده بيرجّع الحفرة (using بتاع `for all` بيحكم DELETE كمان، فأي viewer بيمسح).
-- استخدمه بس لو لازم ترجع بالكود فورًا؛ الإصلاح هو اللي المفروض يفضل.
begin;

drop policy if exists ad_read on public.agent_definitions;
drop policy if exists ad_insert on public.agent_definitions;
drop policy if exists ad_update on public.agent_definitions;
drop policy if exists ad_delete on public.agent_definitions;
create policy ad_write on public.agent_definitions for all to public
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists av_read on public.agent_versions;
drop policy if exists av_insert on public.agent_versions;
drop policy if exists av_update on public.agent_versions;
drop policy if exists av_delete on public.agent_versions;
create policy av_write on public.agent_versions for all to public
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists bbc_read on public.brand_brain_conflicts;
drop policy if exists bbc_insert on public.brand_brain_conflicts;
drop policy if exists bbc_update on public.brand_brain_conflicts;
drop policy if exists bbc_delete on public.brand_brain_conflicts;
create policy bbc_write on public.brand_brain_conflicts for all to public
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists cl_read on public.clients;
drop policy if exists cl_insert on public.clients;
drop policy if exists cl_update on public.clients;
drop policy if exists cl_delete on public.clients;
create policy cl_write on public.clients for all to public
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists pf_read on public.project_files;
drop policy if exists pf_insert on public.project_files;
drop policy if exists pf_update on public.project_files;
drop policy if exists pf_delete on public.project_files;
create policy pf_write on public.project_files for all to public
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists pr_read on public.projects;
drop policy if exists pr_insert on public.projects;
drop policy if exists pr_update on public.projects;
drop policy if exists pr_delete on public.projects;
create policy pr_write on public.projects for all to public
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists sov_read on public.stage_output_versions;
drop policy if exists sov_insert on public.stage_output_versions;
drop policy if exists sov_update on public.stage_output_versions;
drop policy if exists sov_delete on public.stage_output_versions;
create policy sov_write on public.stage_output_versions for all to public
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists so_read on public.stage_outputs;
drop policy if exists so_insert on public.stage_outputs;
drop policy if exists so_update on public.stage_outputs;
drop policy if exists so_delete on public.stage_outputs;
create policy so_write on public.stage_outputs for all to public
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists store_domains_read on public.store_domains;
drop policy if exists store_domains_insert on public.store_domains;
drop policy if exists store_domains_update on public.store_domains;
drop policy if exists store_domains_delete on public.store_domains;
create policy store_domains_write on public.store_domains for all to public
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

commit;
