-- 0375 v2 (تصحيح) — سياسة لكل أمر، مفيش `for all` خالص.
-- الـ`for all` نفسها هي الحفرة: الـ`using` بتاعها بيحكم SELECT وDELETE مع بعض. الفصل الكامل:
--   select  → using (member)            القراية لكل عضو زي ما هي
--   insert  → with check (editor)
--   update  → using (editor) + with check (editor)
--   delete  → using (editor)
begin;

-- agent_definitions
drop policy if exists ad_write on public.agent_definitions;
-- الاسم الأقدم من الشكل الأول: `for all` واحدة. مش موجودة على الحي (صفر `cmd='ALL'`)،
-- وسطر `drop` هنا عشان التركيب من الصفر مايورّثش الشكل القديم.
drop policy if exists ad_all on public.agent_definitions;
drop policy if exists ad_read on public.agent_definitions;
drop policy if exists ad_insert on public.agent_definitions;
drop policy if exists ad_update on public.agent_definitions;
drop policy if exists ad_delete on public.agent_definitions;
create policy ad_read on public.agent_definitions for select to public
  using (public.is_workspace_member(workspace_id));
create policy ad_insert on public.agent_definitions for insert to public
  with check (public.is_workspace_editor(workspace_id));
create policy ad_update on public.agent_definitions for update to public
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));
create policy ad_delete on public.agent_definitions for delete to public
  using (public.is_workspace_editor(workspace_id));

-- agent_versions
drop policy if exists av_write on public.agent_versions;
-- الاسم الأقدم من الشكل الأول: `for all` واحدة. مش موجودة على الحي (صفر `cmd='ALL'`)،
-- وسطر `drop` هنا عشان التركيب من الصفر مايورّثش الشكل القديم.
drop policy if exists av_all on public.agent_versions;
drop policy if exists av_read on public.agent_versions;
drop policy if exists av_insert on public.agent_versions;
drop policy if exists av_update on public.agent_versions;
drop policy if exists av_delete on public.agent_versions;
create policy av_read on public.agent_versions for select to public
  using (public.is_workspace_member(workspace_id));
create policy av_insert on public.agent_versions for insert to public
  with check (public.is_workspace_editor(workspace_id));
create policy av_update on public.agent_versions for update to public
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));
create policy av_delete on public.agent_versions for delete to public
  using (public.is_workspace_editor(workspace_id));

-- brand_brain_conflicts
drop policy if exists bbc_write on public.brand_brain_conflicts;
-- الاسم الأقدم من الشكل الأول: `for all` واحدة. مش موجودة على الحي (صفر `cmd='ALL'`)،
-- وسطر `drop` هنا عشان التركيب من الصفر مايورّثش الشكل القديم.
drop policy if exists bbc_all on public.brand_brain_conflicts;
drop policy if exists bbc_read on public.brand_brain_conflicts;
drop policy if exists bbc_insert on public.brand_brain_conflicts;
drop policy if exists bbc_update on public.brand_brain_conflicts;
drop policy if exists bbc_delete on public.brand_brain_conflicts;
create policy bbc_read on public.brand_brain_conflicts for select to public
  using (public.is_workspace_member(workspace_id));
create policy bbc_insert on public.brand_brain_conflicts for insert to public
  with check (public.is_workspace_editor(workspace_id));
create policy bbc_update on public.brand_brain_conflicts for update to public
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));
create policy bbc_delete on public.brand_brain_conflicts for delete to public
  using (public.is_workspace_editor(workspace_id));

-- clients
drop policy if exists cl_write on public.clients;
-- الاسم الأقدم من الشكل الأول: `for all` واحدة. مش موجودة على الحي (صفر `cmd='ALL'`)،
-- وسطر `drop` هنا عشان التركيب من الصفر مايورّثش الشكل القديم.
drop policy if exists cl_all on public.clients;
drop policy if exists cl_read on public.clients;
drop policy if exists cl_insert on public.clients;
drop policy if exists cl_update on public.clients;
drop policy if exists cl_delete on public.clients;
create policy cl_read on public.clients for select to public
  using (public.is_workspace_member(workspace_id));
create policy cl_insert on public.clients for insert to public
  with check (public.is_workspace_editor(workspace_id));
create policy cl_update on public.clients for update to public
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));
create policy cl_delete on public.clients for delete to public
  using (public.is_workspace_editor(workspace_id));

-- project_files
drop policy if exists pf_write on public.project_files;
-- الاسم الأقدم من الشكل الأول: `for all` واحدة. مش موجودة على الحي (صفر `cmd='ALL'`)،
-- وسطر `drop` هنا عشان التركيب من الصفر مايورّثش الشكل القديم.
drop policy if exists pf_all on public.project_files;
drop policy if exists pf_read on public.project_files;
drop policy if exists pf_insert on public.project_files;
drop policy if exists pf_update on public.project_files;
drop policy if exists pf_delete on public.project_files;
create policy pf_read on public.project_files for select to public
  using (public.is_workspace_member(workspace_id));
create policy pf_insert on public.project_files for insert to public
  with check (public.is_workspace_editor(workspace_id));
create policy pf_update on public.project_files for update to public
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));
create policy pf_delete on public.project_files for delete to public
  using (public.is_workspace_editor(workspace_id));

-- projects
drop policy if exists pr_write on public.projects;
-- الاسم الأقدم من الشكل الأول: `for all` واحدة. مش موجودة على الحي (صفر `cmd='ALL'`)،
-- وسطر `drop` هنا عشان التركيب من الصفر مايورّثش الشكل القديم.
drop policy if exists pr_all on public.projects;
drop policy if exists pr_read on public.projects;
drop policy if exists pr_insert on public.projects;
drop policy if exists pr_update on public.projects;
drop policy if exists pr_delete on public.projects;
create policy pr_read on public.projects for select to public
  using (public.is_workspace_member(workspace_id));
create policy pr_insert on public.projects for insert to public
  with check (public.is_workspace_editor(workspace_id));
create policy pr_update on public.projects for update to public
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));
create policy pr_delete on public.projects for delete to public
  using (public.is_workspace_editor(workspace_id));

-- stage_output_versions
drop policy if exists sov_write on public.stage_output_versions;
-- الاسم الأقدم من الشكل الأول: `for all` واحدة. مش موجودة على الحي (صفر `cmd='ALL'`)،
-- وسطر `drop` هنا عشان التركيب من الصفر مايورّثش الشكل القديم.
drop policy if exists sov_all on public.stage_output_versions;
drop policy if exists sov_read on public.stage_output_versions;
drop policy if exists sov_insert on public.stage_output_versions;
drop policy if exists sov_update on public.stage_output_versions;
drop policy if exists sov_delete on public.stage_output_versions;
create policy sov_read on public.stage_output_versions for select to public
  using (public.is_workspace_member(workspace_id));
create policy sov_insert on public.stage_output_versions for insert to public
  with check (public.is_workspace_editor(workspace_id));
create policy sov_update on public.stage_output_versions for update to public
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));
create policy sov_delete on public.stage_output_versions for delete to public
  using (public.is_workspace_editor(workspace_id));

-- stage_outputs
drop policy if exists so_write on public.stage_outputs;
-- الاسم الأقدم من الشكل الأول: `for all` واحدة. مش موجودة على الحي (صفر `cmd='ALL'`)،
-- وسطر `drop` هنا عشان التركيب من الصفر مايورّثش الشكل القديم.
drop policy if exists so_all on public.stage_outputs;
drop policy if exists so_read on public.stage_outputs;
drop policy if exists so_insert on public.stage_outputs;
drop policy if exists so_update on public.stage_outputs;
drop policy if exists so_delete on public.stage_outputs;
create policy so_read on public.stage_outputs for select to public
  using (public.is_workspace_member(workspace_id));
create policy so_insert on public.stage_outputs for insert to public
  with check (public.is_workspace_editor(workspace_id));
create policy so_update on public.stage_outputs for update to public
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));
create policy so_delete on public.stage_outputs for delete to public
  using (public.is_workspace_editor(workspace_id));

-- store_domains
drop policy if exists store_domains_write on public.store_domains;
-- الاسم الأقدم من الشكل الأول: `for all` واحدة. مش موجودة على الحي (صفر `cmd='ALL'`)،
-- وسطر `drop` هنا عشان التركيب من الصفر مايورّثش الشكل القديم.
drop policy if exists store_domains_all on public.store_domains;
drop policy if exists store_domains_read on public.store_domains;
drop policy if exists store_domains_insert on public.store_domains;
drop policy if exists store_domains_update on public.store_domains;
drop policy if exists store_domains_delete on public.store_domains;
create policy store_domains_read on public.store_domains for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy store_domains_insert on public.store_domains for insert to authenticated
  with check (public.is_workspace_editor(workspace_id));
create policy store_domains_update on public.store_domains for update to authenticated
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));
create policy store_domains_delete on public.store_domains for delete to authenticated
  using (public.is_workspace_editor(workspace_id));

commit;
