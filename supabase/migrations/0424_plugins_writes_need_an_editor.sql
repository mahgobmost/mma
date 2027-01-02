-- 0424: البلجن — الكتابة للمحرّر، مش لأي عضو.
--
-- **العيب (مراجعة Muse ٢، على `b8eea1f`):** `0033_plugins.sql` كتب سياسة واحدة `plugins_all` بـ
-- **العضوية بس** (ومثلها `plugin_runs_all`). يعني أي **viewer** في المساحة يقدر يكتب `plugins.config` —
-- والـ`config` هو اللي بيقول لمين البلجن بيبعت، وبأي سر (`auth_env`). العضوية مش دور.
--
-- **القاعدة:** القراية لكل عضو، والكتابة (`insert`/`update`/`delete`) لأصحاب `owner`/`editor` بس.
-- الحل **restrictive**: بيتجمع بـAND مع السياسة الموجودة، فبيضيّق ومابيوسّعش، ومش محتاج أعرف أسماء
-- السياسات الحالية.
--
-- `plugin_runs` مش هنا: النداء بيتكتب من الراوت بعد فحص الدور، والسجل نفسه لازم يفضل يكتبه كل من
-- شغّل — لكن **مين يقدر يشغّل** ده قرار الراوت (`editorOfPlugin` في `app/api/plugins/route.ts`).
--
-- Rollback: supabase/migrations/0424_plugins_writes_need_an_editor.rollback.sql
begin;

drop policy if exists plugins_writer_only on public.plugins;
create policy plugins_writer_only on public.plugins
  as restrictive
  for all
  to authenticated
  using (
    exists (
      select 1
        from public.memberships m
       where m.user_id = auth.uid()
         and m.deleted_at is null
         and m.role in ('owner', 'editor')
         and m.workspace_id = plugins.workspace_id
    )
  )
  with check (
    exists (
      select 1
        from public.memberships m
       where m.user_id = auth.uid()
         and m.deleted_at is null
         and m.role in ('owner', 'editor')
         and m.workspace_id = plugins.workspace_id
    )
  );

commit;
