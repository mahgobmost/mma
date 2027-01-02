-- 0424: البلجن — الكتابة للمحرّر، والقراية ماتتلمسش.
--
-- **التصحيح (٢ يناير، بعد قياس على الحي):** النسخة الأولى من الملف ده كتبت سياسة **restrictive
-- `for all`**، و`for all` بتغطي `select` كمان — فبتتجمع بـAND مع `plugins_read` وتقفل القراية على
-- الـviewer (كان بيقرا 15 صف، بقى صفر). الحارس في `lib/db/no-restrictive-for-all.test.ts` بيمنع تكرارها.
--
-- **والتصحيح التاني:** السياسات الحية على `plugins` **مش** عضوية-بس زي ما `0033` بيقول — هي مقسومة
-- بدور أصلاً (`plugins_read` لكل عضو · `plugins_insert/update/delete` بـ`is_workspace_editor`). يعني
-- الثقب اللي في تعليق `0033` مقفول من ميجريشن تاني. الملف ده defence-in-depth: بيعيد نفس القاعدة
-- **على الكتابة بس**، فلو سياسة كتابة انفتحت يوم بالغلط، الشرط ده يفضل حاجز.
--
-- Rollback: supabase/migrations/0424_plugins_writes_need_an_editor.rollback.sql
begin;

drop policy if exists plugins_write_insert on public.plugins;
create policy plugins_write_insert on public.plugins
  as restrictive
  for insert
  to authenticated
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

drop policy if exists plugins_write_update on public.plugins;
create policy plugins_write_update on public.plugins
  as restrictive
  for update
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

drop policy if exists plugins_write_delete on public.plugins;
create policy plugins_write_delete on public.plugins
  as restrictive
  for delete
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
  );

commit;
